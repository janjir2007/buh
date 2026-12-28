// Тэмцээний явц. Бүх үйлдэл эхлээд Tournament мөрийг түгжинэ: нэг тэмцээний үйлдлүүд нэг нэгээрээ орно.
// Тиймээс хоёр ажилтан зэрэг дарахад нэгийнх нь орж, нөгөөд нь 409 очно.
const { Op } = require('sequelize');
const { Entry, Match, Tournament } = require('../models');
const { clock } = require('./dates');
const { bad, conflict, notFound } = require('./errors');
const pairing = require('./pairing');
const points = require('./points');
const audit = require('./audit');
const tx = require('./tx');

async function lockTournament(id, transaction) {
  const t = await Tournament.findByPk(id, { lock: transaction.LOCK.UPDATE, transaction });
  if (!t) throw notFound('Тэмцээн олдсонгүй.');
  return t;
}

// Барилдааныг тэмцээнийх нь түгжээтэй хамт авна. Түгжсэний ДАРАА уншина: түүнээс өмнөх утга хуучирсан байж болно.
async function lockMatch(id, transaction) {
  const found = await Match.findByPk(id, { attributes: ['tournamentId'], transaction });
  if (!found) throw notFound('Барилдаан олдсонгүй.');
  const tournament = await lockTournament(found.tournamentId, transaction);
  const match = await Match.findByPk(id, { transaction });
  // Хүлээж байх хооронд буцаалтаар даваа нь устсан байж болно
  if (!match) throw conflict('Оноолт өөрчлөгдсөн байна. Дахин ачаална уу.');
  return { tournament, match };
}

const roundMatches = (tournamentId, round, transaction) => Match.findAll({
  where: { tournamentId, round }, order: [['position', 'ASC']], transaction,
});

function assertLive(t) {
  if (t.status !== 'live') throw conflict('Тэмцээн явагдаагүй байна.');
}

async function createRound(t, round, ids, seed, transaction) {
  const rows = pairing.draw(ids, seed).map((m) => ({
    ...m,
    tournamentId: t.id,
    round,
    ...(m.bye && { status: 'done', winnerId: m.redId }),
  }));
  return Match.bulkCreate(rows, { transaction });
}

// Бүртгэл хаагдсаны дараа 1-р давааны оноолт. Эхлэхээс өмнө дахин хийж болно.
function draw(tournamentId, { admin, seed = pairing.newSeed(), transaction: outer } = {}) {
  return tx(outer, async (transaction) => {
    const t = await lockTournament(tournamentId, transaction);
    if (t.status !== 'closed') throw conflict('Оноолт хийхийн өмнө бүртгэлийг хаана уу.');
    const entries = await Entry.findAll({
      where: { tournamentId, status: 'approved' }, order: [['wrestlerId', 'ASC']], transaction,
    });
    await Match.destroy({ where: { tournamentId }, transaction });
    const matches = await createRound(t, 1, entries.map((e) => e.wrestlerId), seed, transaction);
    await audit(admin, 'draw', 'tournament', t.id, { round: 1, seed, wrestlers: entries.length }, transaction);
    return matches;
  });
}

function start(tournamentId, { admin, seed, transaction: outer } = {}) {
  return tx(outer, async (transaction) => {
    const t = await lockTournament(tournamentId, transaction);
    if (t.status !== 'closed') {
      throw conflict(t.status === 'live' ? 'Тэмцээн аль хэдийн эхэлсэн байна.' : 'Эхлүүлэхийн өмнө бүртгэлийг хаана уу.');
    }
    if (!await Match.count({ where: { tournamentId }, transaction })) await draw(tournamentId, { admin, seed, transaction });
    await t.update({ status: 'live', currentRound: 1, startedAt: clock.now() }, { transaction });
    await audit(admin, 'start', 'tournament', t.id, {}, transaction);
    return t;
  });
}

// Гараар солих: тухайн давааны нэг ч барилдаан эхлээгүй үед
function swap(tournamentId, a, b, { admin, transaction: outer } = {}) {
  return tx(outer, async (transaction) => {
    const t = await lockTournament(tournamentId, transaction);
    if (!['closed', 'live'].includes(t.status)) throw conflict('Одоо хосыг солих боломжгүй.');
    const round = t.currentRound || 1;
    const rows = await roundMatches(t.id, round, transaction);
    if (!rows.length) throw conflict('Эхлээд оноолт хийнэ үү.');
    if (rows.some((m) => !m.bye && m.status !== 'pending')) throw conflict('Даваа эхэлсэн тул хосыг солих боломжгүй.');
    const changed = pairing.swap(rows.map((m) => ({ id: m.id, redId: m.redId, blueId: m.blueId })), a, b);
    for (const { id, redId, blueId } of changed) {
      const m = rows.find((x) => x.id === id);
      // Өрсөлдөгч нь солигдсон тул "ирлээ" тэмдгийг дахин дарна
      await m.update({ redId, blueId, redReadyAt: null, blueReadyAt: null, ...(m.bye && { winnerId: redId }) }, { transaction });
    }
    await audit(admin, 'swap', 'tournament', t.id, { round, wrestlers: [a, b] }, transaction);
    return roundMatches(t.id, round, transaction);
  });
}

function startMatch(matchId, { admin, transaction: outer } = {}) {
  return tx(outer, async (transaction) => {
    const { tournament, match } = await lockMatch(matchId, transaction);
    assertLive(tournament);
    if (match.status !== 'pending') throw conflict('Барилдаан аль хэдийн эхэлсэн байна.');
    await match.update({ status: 'live', startedAt: clock.now() }, { transaction });
    await audit(admin, 'match_start', 'match', match.id, { tournamentId: tournament.id }, transaction);
    return match;
  });
}

// Дүн оруулах. Эхэлснийг тэмдэглээгүй (pending) барилдаанд ч шууд оруулж болно: эхэлсэн, дууссан нь нэг цаг болно.
// Давааны сүүлийн дүн орвол дараагийн давааг мөн энэ transaction дотор үүсгэнэ.
function setResult(matchId, winnerId, { admin, seed = pairing.newSeed(), transaction: outer } = {}) {
  return tx(outer, async (transaction) => {
    const { tournament: t, match } = await lockMatch(matchId, transaction);
    assertLive(t);
    if (match.status === 'done') throw conflict('Энэ барилдааны дүн аль хэдийн орсон байна.');
    if (![match.redId, match.blueId].includes(winnerId)) throw bad('Ялагч энэ барилдааны хоёр бөхийн нэг байх ёстой.');
    const now = clock.now();
    const last = await Match.max('resultNo', { where: { tournamentId: t.id }, transaction });
    await match.update({
      status: 'done', winnerId, startedAt: match.startedAt ?? now, finishedAt: now, resultNo: (last || 0) + 1,
    }, { transaction });
    await audit(admin, 'result', 'match', match.id, { tournamentId: t.id, round: t.currentRound, winnerId }, transaction);

    const rows = await roundMatches(t.id, t.currentRound, transaction);
    const roundDone = rows.every((m) => m.status === 'done');
    if (roundDone && rows.length > 1) {
      await createRound(t, t.currentRound + 1, rows.map((m) => m.winnerId), seed, transaction);
      await t.update({ currentRound: t.currentRound + 1 }, { transaction });
      await audit(admin, 'draw', 'tournament', t.id, { round: t.currentRound, seed, wrestlers: rows.length }, transaction);
    }
    return { match, roundDone, final: rows.length === 1, currentRound: t.currentRound };
  });
}

// Зөвхөн хамгийн сүүлийн дүн. matchId заавал: хоёр ажилтан зэрэг дарахад хоёр дүн буцахаас хамгаална.
function undoResult(matchId, { admin, transaction: outer } = {}) {
  return tx(outer, async (transaction) => {
    const { tournament: t, match } = await lockMatch(matchId, transaction);
    assertLive(t);
    const last = await Match.max('resultNo', { where: { tournamentId: t.id }, transaction });
    if (!match.resultNo || match.resultNo !== last) throw conflict('Зөвхөн хамгийн сүүлийн дүнг буцаана.');
    if (match.round < t.currentRound) {
      const next = await roundMatches(t.id, t.currentRound, transaction);
      if (next.some((m) => m.status !== 'pending')) throw conflict('Дараагийн даваа эхэлсэн тул буцаах боломжгүй.');
      await Match.destroy({ where: { tournamentId: t.id, round: t.currentRound }, transaction });
      await t.update({ currentRound: match.round }, { transaction });
    }
    const { winnerId } = match;
    await match.update({ status: 'live', winnerId: null, finishedAt: null, resultNo: null }, { transaction });
    await audit(admin, 'undo', 'match', match.id, { tournamentId: t.id, round: match.round, winnerId }, transaction);
    return match;
  });
}

// Финалын дүн орсны дараа ажилтан дуусгана. Оноо энд нэг л удаа бичигдэнэ. Үүний дараа буцаахгүй.
function finish(tournamentId, { admin, transaction: outer } = {}) {
  return tx(outer, async (transaction) => {
    const t = await lockTournament(tournamentId, transaction);
    if (t.status === 'finished') throw conflict('Тэмцээн аль хэдийн дууссан байна.');
    assertLive(t);
    const rows = await roundMatches(t.id, t.currentRound, transaction);
    if (rows.length !== 1 || rows[0].status !== 'done') throw conflict('Финалын барилдаан дуусаагүй байна.');
    await t.update({ status: 'finished', championId: rows[0].winnerId, finishedAt: clock.now() }, { transaction });
    await points.award(t, transaction);
    await audit(admin, 'finish', 'tournament', t.id, { championId: t.championId }, transaction);
    return t;
  });
}

// "Би танхимд ирлээ" / болих
function setReady(wrestlerId, ready, { transaction: outer } = {}) {
  return tx(outer, async (transaction) => {
    const mine = { [Op.or]: [{ redId: wrestlerId }, { blueId: wrestlerId }] };
    const found = await Match.findOne({
      where: { ...mine, status: 'pending' },
      include: [{ association: 'tournament', where: { status: 'live' }, attributes: [] }],
      order: [['id', 'DESC']],
      transaction,
    });
    if (!found) throw conflict('Танд хүлээгдэж буй барилдаан алга.');
    const { match } = await lockMatch(found.id, transaction);
    const side = match.redId === wrestlerId ? 'redReadyAt' : match.blueId === wrestlerId ? 'blueReadyAt' : null;
    if (match.status !== 'pending' || !side) throw conflict('Оноолт өөрчлөгдсөн байна. Дахин ачаална уу.');
    // Дахин дарвал анхны цаг хэвээр
    return match.update({ [side]: ready ? match[side] ?? clock.now() : null }, { transaction });
  });
}

module.exports = { lockTournament, draw, start, swap, startMatch, setResult, undoResult, finish, setReady };
