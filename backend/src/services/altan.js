// Алтан цомын уулзалт. Үйлдэл бүр улирлыг (SHARE), дараа нь уулзалтыг (UPDATE) энэ дарааллаар түгжинэ:
// нэг уулзалтын үйлдлүүд нэг нэгээрээ орно, хоёр ажилтан зэрэг дарахад нэгийнх нь хадгалагдаж нөгөөд нь 409 очно.
// Энэ барилдаан чансаа, жилийн дүнд орохгүй: PointEntry, SeasonRecord бичихгүй (docs/QUESTIONS.md).
const { Op } = require('sequelize');
const { Meeting, Season, TeamBout, TeamEntry, TeamMember } = require('../models');
const { MEETING_STAGES } = require('../config/constants');
const { clock } = require('./dates');
const { bad, conflict, notFound } = require('./errors');
const { validate } = require('./validate');
const audit = require('./audit');
const tx = require('./tx');

// ---- Дүрэм: бүгд улирлын тохиргооноос ----
const totalBouts = (season) => season.lineupSize ** 2;
const winningScore = (season) => Math.floor(totalBouts(season) / 2) + 1;

// Хоёр багийн n бөх → n даваа, даваа бүрт n барилдаан. Хүн бүр даваанд нэг удаа, өрсөлдөгч бүртэй нэг л удаа.
function schedule(home, away) {
  const n = home.length;
  if (!n || away.length !== n) throw bad('Хоёр багийн бөхийн тоо тэнцүү байх ёстой.');
  if (new Set([...home, ...away]).size !== n * 2) throw bad('Нэг бөх хоёр удаа орсон байна.');
  return Array.from({ length: n * n }, (_, i) => {
    const round = Math.floor(i / n) + 1;
    const p = i % n;
    return { round, position: p + 1, homeId: home[p], awayId: away[(p + round - 1) % n] };
  });
}

const isDone = (b) => b.status === 'done';
const scoreOf = (bouts) => ({
  homeScore: bouts.filter((b) => b.winnerId && b.winnerId === b.homeId).length,
  awayScore: bouts.filter((b) => b.winnerId && b.winnerId === b.awayId).length,
});
// Дуусаагүй хамгийн эхний даваа. Бүгд дууссан бол сүүлийнх, барилдаангүй бол null.
const currentRound = (bouts) => (bouts.find((b) => !isDone(b)) ?? bouts.at(-1))?.round ?? null;
// Орлуулга орж болох даваа: нэг ч барилдаан нь эхлээгүй хамгийн эхнийх
function nextOpenRound(bouts) {
  const started = Math.max(0, ...bouts.filter((b) => b.status !== 'pending').map((b) => b.round));
  return bouts.find((b) => b.round > started)?.round ?? null;
}

// Байр: хожил, цөөн хожигдол, авсан барилдаан. Тэгэхэд ч тэнцвэл байраа хуваана (түр дүрэм, docs/QUESTIONS.md).
// playoff: шигшээд гарах байранд яг багтсан. Хилийн байрыг хэд хэдэн баг хуваасан бол хэнийг нь ч тэмдэглэхгүй.
function table(entryIds, meetings, playoffTeams) {
  const rows = new Map(entryIds.map((entryId) => [entryId, { entryId, played: 0, wins: 0, losses: 0, boutsWon: 0 }]));
  for (const m of meetings) {
    if (m.stage !== 'league' || m.status !== 'done') continue;
    for (const [id, own, other] of [[m.homeId, m.homeScore, m.awayScore], [m.awayId, m.awayScore, m.homeScore]]) {
      const row = rows.get(id);
      row.played += 1;
      row[own > other ? 'wins' : 'losses'] += 1;
      row.boutsWon += own;
    }
  }
  const compare = (a, b) => b.wins - a.wins || a.losses - b.losses || b.boutsWon - a.boutsWon;
  const list = [...rows.values()].sort(compare);
  return list.map((row) => {
    const rank = list.findIndex((x) => compare(x, row) === 0) + 1;
    const shared = list.filter((x) => compare(x, row) === 0).length;
    return { ...row, rank, playoff: rank + shared - 1 <= playoffTeams };
  });
}

// ---- Түгжээ ----
async function lockSeason(id, transaction, lock = transaction.LOCK.UPDATE) {
  const season = await Season.findByPk(id, { lock, transaction });
  if (!season) throw notFound('Улирал олдсонгүй.');
  return season;
}

// exclusive: олон уулзалтын дунд дараалал (resultNo) өгөх үйлдэлд
async function lockMeeting(id, transaction, { exclusive = false } = {}) {
  const found = await Meeting.findByPk(id, { attributes: ['seasonId'], transaction });
  if (!found) throw notFound('Уулзалт олдсонгүй.');
  const season = await lockSeason(found.seasonId, transaction, exclusive ? transaction.LOCK.UPDATE : transaction.LOCK.SHARE);
  const meeting = await Meeting.findByPk(id, { lock: transaction.LOCK.UPDATE, transaction });
  return { season, meeting };
}

async function lockBout(id, transaction) {
  const found = await TeamBout.findByPk(id, { attributes: ['meetingId'], transaction });
  if (!found) throw notFound('Барилдаан олдсонгүй.');
  const { season, meeting } = await lockMeeting(found.meetingId, transaction);
  const bouts = await boutsOf(meeting.id, transaction);
  const bout = bouts.find((b) => b.id === id);
  if (!bout) throw conflict('Бүрэлдэхүүн өөрчлөгдсөн байна. Дахин ачаална уу.');
  return { season, meeting, bouts, bout };
}

const boutsOf = (meetingId, transaction) => TeamBout.findAll({
  where: { meetingId }, order: [['round', 'ASC'], ['position', 'ASC']], transaction,
});

function assertSeasonLive(season) {
  if (season.status !== 'live') throw conflict(season.status === 'draft' ? 'Улирал хараахан эхлээгүй байна.' : 'Улирал дууссан байна.');
}
function assertLive(season, meeting) {
  assertSeasonLive(season);
  if (meeting.status !== 'live') throw conflict('Уулзалт явагдаагүй байна.');
}
function assertScheduled(meeting) {
  if (meeting.status !== 'scheduled') throw conflict('Уулзалт аль хэдийн эхэлсэн, дууссан эсвэл цуцлагдсан байна.');
}

// ---- Уулзалт товлох ----
const when = {
  date: { label: 'Өдөр', type: 'date', required: true },
  time: { label: 'Цаг', type: 'time', required: true },
  location: { label: 'Байршил', required: true, max: 200 },
};

// Улаанбаатарын цаг: UTC+8, зуны цаг байхгүй
const startsAt = ({ date, time }) => new Date(`${date}T${time}:00+08:00`);

const ROUND = { label: 'Тойрог', type: 'int', required: true, min: 1 };

// Лигийн нэг тойрогт баг нэг л удаа барилдана
async function assertFree(season, { round, homeId, awayId }, transaction, exceptId = 0) {
  if (round > season.rounds) throw bad(`Энэ улирал ${season.rounds} тойрогтой.`);
  const busy = await Meeting.findOne({
    where: {
      id: { [Op.ne]: exceptId },
      seasonId: season.id,
      stage: 'league',
      round,
      status: { [Op.ne]: 'cancelled' },
      [Op.or]: [{ homeId: [homeId, awayId] }, { awayId: [homeId, awayId] }],
    },
    include: ['home', 'away'].map((association) => ({ association, include: ['team'] })),
    transaction,
  });
  if (!busy) return;
  const { team } = [homeId, awayId].includes(busy.homeId) ? busy.home : busy.away;
  throw conflict(`«${team.name}» баг ${round}-р тойрогт аль хэдийн уулзалттай байна.`);
}

function createMeeting(seasonId, body, { admin, transaction: outer } = {}) {
  const data = validate(body, {
    ...when,
    stage: { label: 'Шат', enum: MEETING_STAGES, required: true },
    homeId: { label: 'Эхний баг', type: 'int', required: true },
    awayId: { label: 'Хоёр дахь баг', type: 'int', required: true },
  });
  const round = data.stage === 'league' ? validate(body, { round: ROUND }).round : null;
  const { homeId, awayId, stage, location } = data;
  if (homeId === awayId) throw bad('Хоёр өөр баг сонгоно уу.');
  return tx(outer, async (transaction) => {
    const season = await lockSeason(seasonId, transaction);
    if (season.status === 'finished') throw conflict('Улирал дууссан байна.');
    if (await TeamEntry.count({ where: { id: [homeId, awayId], seasonId }, transaction }) !== 2) throw bad('Баг энэ улиралд оролцоогүй байна.');
    if (round) await assertFree(season, { round, homeId, awayId }, transaction);
    const meeting = await Meeting.create({ seasonId, stage, round, homeId, awayId, location, startsAt: startsAt(data) }, { transaction });
    await audit(admin, 'create', 'meeting', meeting.id, { seasonId, stage, round, homeId, awayId }, transaction);
    return meeting;
  });
}

function updateMeeting(id, body, { admin, transaction: outer } = {}) {
  const data = validate(body, when);
  return tx(outer, async (transaction) => {
    const { season, meeting } = await lockMeeting(id, transaction, { exclusive: true });
    if (season.status === 'finished') throw conflict('Улирал дууссан байна.');
    if (meeting.status === 'cancelled') throw conflict('Цуцалсан уулзалтыг засах боломжгүй.');
    const patch = { startsAt: startsAt(data), location: data.location };
    if (meeting.stage === 'league' && body.round !== undefined) {
      patch.round = validate(body, { round: ROUND }).round;
      if (patch.round !== meeting.round) {
        await assertFree(season, { round: patch.round, homeId: meeting.homeId, awayId: meeting.awayId }, transaction, meeting.id);
      }
    }
    await meeting.update(patch, { transaction });
    await audit(admin, 'update', 'meeting', meeting.id, patch, transaction);
    return meeting;
  });
}

function cancelMeeting(id, { admin, transaction: outer } = {}) {
  return tx(outer, async (transaction) => {
    const { season, meeting } = await lockMeeting(id, transaction);
    if (season.status === 'finished') throw conflict('Улирал дууссан байна.');
    if (!['scheduled', 'live'].includes(meeting.status)) throw conflict('Дууссан эсвэл цуцалсан уулзалтыг цуцлах боломжгүй.');
    const { status } = meeting;
    await meeting.update({ status: 'cancelled' }, { transaction });
    await audit(admin, 'cancel', 'meeting', meeting.id, { from: status }, transaction);
    return meeting;
  });
}

// ---- Бүрэлдэхүүн ----
async function assertMembers(meeting, sides, transaction) {
  for (const [entryId, ids] of sides) {
    const found = await TeamMember.count({ where: { teamEntryId: entryId, wrestlerId: ids }, transaction });
    if (found !== new Set(ids).size) throw conflict('Багийн бүрэлдэхүүнд байхгүй бөх сонгосон байна. Дахин ачаална уу.');
  }
}

// Эхлэхээс өмнө хэдэн ч удаа сольж болно. Барилдаанууд эндээс үүснэ, эхлэх хүртэл нийтэд харагдахгүй.
function saveLineup(id, { home, away }, { admin, transaction: outer } = {}) {
  return tx(outer, async (transaction) => {
    const { season, meeting } = await lockMeeting(id, transaction);
    if (season.status === 'finished') throw conflict('Улирал дууссан байна.');
    assertScheduled(meeting);
    if (home.length !== season.lineupSize || away.length !== season.lineupSize) throw bad(`Баг бүрээс яг ${season.lineupSize} бөх сонгоно уу.`);
    const rows = schedule(home, away);
    await assertMembers(meeting, [[meeting.homeId, home], [meeting.awayId, away]], transaction);
    await TeamBout.destroy({ where: { meetingId: id }, transaction });
    await TeamBout.bulkCreate(rows.map((r) => ({ ...r, meetingId: id })), { transaction });
    await audit(admin, 'lineup', 'meeting', id, { home, away }, transaction);
    return meeting;
  });
}

function startMeeting(id, { admin, transaction: outer } = {}) {
  return tx(outer, async (transaction) => {
    const { season, meeting } = await lockMeeting(id, transaction);
    assertSeasonLive(season);
    assertScheduled(meeting);
    if (!await TeamBout.count({ where: { meetingId: id }, transaction })) throw conflict('Эхлээд хоёр багийн бүрэлдэхүүнийг оруулна уу.');
    await meeting.update({ status: 'live', startedAt: clock.now() }, { transaction });
    await audit(admin, 'start', 'meeting', id, {}, transaction);
    return meeting;
  });
}

// Орлуулга: эхлээгүй дараагийн даваанаас. Дууссан барилдаан хуучин бөхийнхөө нэр дээр үлдэнэ.
// round: ажилтны дэлгэц дээр харсан даваа. Энэ хооронд эхэлсэн бол 409.
function substitute(id, { side, outId, inId, round }, { admin, transaction: outer } = {}) {
  return tx(outer, async (transaction) => {
    const { season, meeting } = await lockMeeting(id, transaction);
    assertLive(season, meeting);
    const bouts = await boutsOf(id, transaction);
    const from = nextOpenRound(bouts);
    if (!from) throw conflict('Сүүлийн даваа эхэлсэн тул бөх солих боломжгүй.');
    if (round !== undefined && round !== from) throw conflict('Даваа өөрчлөгдсөн байна. Дахин ачаална уу.');
    const [own, other, entryId] = side === 'home' ? ['homeId', 'awayId', meeting.homeId] : ['awayId', 'homeId', meeting.awayId];
    const later = bouts.filter((b) => b.round >= from);
    const mine = later.filter((b) => b[own] === outId);
    if (!mine.length) throw conflict('Гарах бөх үлдсэн даваанд алга. Дахин ачаална уу.');
    if (later.some((b) => b[own] === inId)) throw conflict('Орох бөх үлдсэн даваанд аль хэдийн барилдахаар байна.');
    await assertMembers(meeting, [[entryId, [inId]]], transaction);
    if (mine.some((b) => bouts.some((x) => x[own] === inId && x[other] === b[other]))) {
      throw conflict('Энэ бөх үлдсэн өрсөлдөгчийнхөө нэгтэй аль хэдийн барилдсан тул орох боломжгүй.');
    }
    for (const b of mine) await b.update({ [own]: inId }, { transaction });
    await audit(admin, 'substitute', 'meeting', id, { side, round: from, outId, inId }, transaction);
    return { meeting, round: from };
  });
}

// ---- Барилдаан ----
// Даваа бүтэн дууссаны дараа л дараагийнх нь эхэлнэ. Нэг даваанд хэд хэдэн барилдаан зэрэг явж болно.
function assertRound(bouts, bout) {
  if (bout.round !== currentRound(bouts)) throw conflict(`${currentRound(bouts)}-р даваа дуусаагүй байна.`);
}

function startBout(id, { admin, transaction: outer } = {}) {
  return tx(outer, async (transaction) => {
    const { season, meeting, bouts, bout } = await lockBout(id, transaction);
    assertLive(season, meeting);
    if (bout.status !== 'pending') throw conflict('Барилдаан аль хэдийн эхэлсэн байна.');
    assertRound(bouts, bout);
    await bout.update({ status: 'live', startedAt: clock.now() }, { transaction });
    await audit(admin, 'match_start', 'team_bout', bout.id, { meetingId: meeting.id }, transaction);
    return bout;
  });
}

// Эхэлснийг тэмдэглээгүй барилдаанд ч шууд оруулж болно.
// seen: ажилтны харсан хос, undoNo. Хоцорч ирсэн дүн өөрчлөгдсөн барилдаанд орохгүй.
function setBoutResult(id, winnerId, { admin, seen = {}, transaction: outer } = {}) {
  return tx(outer, async (transaction) => {
    const { season, meeting, bouts, bout } = await lockBout(id, transaction);
    assertLive(season, meeting);
    if (isDone(bout)) throw conflict('Энэ барилдааны дүн аль хэдийн орсон байна.');
    if (['homeId', 'awayId', 'undoNo'].some((k) => seen[k] !== undefined && seen[k] !== bout[k])) {
      throw conflict('Барилдаан өөрчлөгдсөн байна. Дахин шалгана уу.');
    }
    assertRound(bouts, bout);
    if (![bout.homeId, bout.awayId].includes(winnerId)) throw bad('Ялагч энэ барилдааны хоёр бөхийн нэг байх ёстой.');
    const now = clock.now();
    const last = Math.max(0, ...bouts.map((b) => b.resultNo ?? 0));
    await bout.update({ status: 'done', winnerId, startedAt: bout.startedAt ?? now, finishedAt: now, resultNo: last + 1 }, { transaction });
    await audit(admin, 'result', 'team_bout', bout.id, { meetingId: meeting.id, round: bout.round, winnerId }, transaction);
    return { bout, meeting, ...scoreOf(bouts), allDone: bouts.every(isDone) };
  });
}

const lastResult = (bouts) => bouts.filter((b) => b.resultNo).sort((a, b) => b.resultNo - a.resultNo)[0] ?? null;
const startedAfter = (bouts, bout) => bouts.some((b) => b.round > bout.round && b.status !== 'pending');

// Зөвхөн хамгийн сүүлийн дүн, дараагийн даваа эхлээгүй бол
function undoBout(id, { admin, transaction: outer } = {}) {
  return tx(outer, async (transaction) => {
    const { season, meeting, bouts, bout } = await lockBout(id, transaction);
    assertLive(season, meeting);
    if (lastResult(bouts)?.id !== bout.id) throw conflict('Зөвхөн хамгийн сүүлийн дүнг буцаана.');
    if (startedAfter(bouts, bout)) throw conflict('Дараагийн даваа эхэлсэн тул буцаах боломжгүй.');
    const { winnerId } = bout;
    await bout.update({ status: 'live', winnerId: null, finishedAt: null, resultNo: null, undoNo: bout.undoNo + 1 }, { transaction });
    await audit(admin, 'undo', 'team_bout', bout.id, { meetingId: meeting.id, round: bout.round, winnerId }, transaction);
    return bout;
  });
}

// ---- Дуусгах, дахин нээх, зөвхөн оноо ----
const nextResultNo = async (seasonId, transaction) => (await Meeting.max('resultNo', { where: { seasonId }, transaction }) || 0) + 1;

function finishMeeting(id, { admin, transaction: outer } = {}) {
  return tx(outer, async (transaction) => {
    const { season, meeting } = await lockMeeting(id, transaction, { exclusive: true });
    if (meeting.status === 'done') throw conflict('Уулзалт аль хэдийн дууссан байна.');
    assertLive(season, meeting);
    const bouts = await boutsOf(id, transaction);
    const left = bouts.filter((b) => !isDone(b)).length;
    if (left) throw conflict(`${left} барилдааны дүн ороогүй байна.`);
    const score = scoreOf(bouts);
    await meeting.update({ status: 'done', ...score, finishedAt: clock.now(), resultNo: await nextResultNo(season.id, transaction) }, { transaction });
    await audit(admin, 'finish', 'meeting', id, score, transaction);
    return meeting;
  });
}

// Зөвхөн эзэмшигч (route шалгана). Дахин дуустал байрын хүснэгтээс хасагдана.
// Барилдаантай нь явагдаж буй төлөвт, зөвхөн оноотой нь товлосон төлөвт буцна.
function reopenMeeting(id, { admin, transaction: outer } = {}) {
  return tx(outer, async (transaction) => {
    const { season, meeting } = await lockMeeting(id, transaction, { exclusive: true });
    assertSeasonLive(season);
    if (meeting.status !== 'done') throw conflict('Зөвхөн дууссан уулзалтыг дахин нээнэ.');
    const { homeScore, awayScore, resultOnly } = meeting;
    await meeting.update({
      status: resultOnly ? 'scheduled' : 'live', resultOnly: false, homeScore: null, awayScore: null, finishedAt: null, resultNo: null, undoNo: meeting.undoNo + 1,
    }, { transaction });
    await audit(admin, 'reopen', 'meeting', id, { homeScore, awayScore, resultOnly }, transaction);
    return meeting;
  });
}

// Хуучин уулзалтын эцсийн оноо, эсвэл түүний засвар. seenNo: ажилтны харсан resultNo (оноогүй бол null).
function setScore(id, { homeScore, awayScore, seenNo }, { admin, transaction: outer } = {}) {
  return tx(outer, async (transaction) => {
    const { season, meeting } = await lockMeeting(id, transaction, { exclusive: true });
    assertSeasonLive(season);
    if (meeting.status === 'done' && !meeting.resultOnly) throw conflict('Энэ уулзалтын оноог барилдаанаас тоолсон тул гараар засахгүй.');
    if (meeting.status !== 'done') assertScheduled(meeting);
    if (seenNo !== meeting.resultNo) throw conflict('Энэ уулзалтын оноо өөрчлөгдсөн байна. Дахин ачаална уу.');
    if (meeting.startsAt > clock.now()) throw conflict('Уулзалтын цаг болоогүй байна.');
    if (Math.min(homeScore, awayScore) < 0 || homeScore + awayScore !== totalBouts(season)) throw bad(`Хоёр багийн онооны нийлбэр ${totalBouts(season)} байх ёстой.`);
    await TeamBout.destroy({ where: { meetingId: id }, transaction }); // эхлээгүй бүрэлдэхүүн
    const before = meeting.status === 'done' ? { homeScore: meeting.homeScore, awayScore: meeting.awayScore } : null;
    await meeting.update({
      status: 'done', resultOnly: true, homeScore, awayScore, finishedAt: meeting.finishedAt ?? clock.now(), resultNo: await nextResultNo(season.id, transaction),
    }, { transaction });
    await audit(admin, 'score', 'meeting', id, { homeScore, awayScore, before }, transaction);
    return meeting;
  });
}

module.exports = {
  totalBouts, winningScore, schedule, scoreOf, currentRound, nextOpenRound, lastResult, startedAfter, table, lockSeason,
  createMeeting, updateMeeting, cancelMeeting, saveLineup, startMeeting, substitute, startBout, setBoutResult, undoBout,
  finishMeeting, reopenMeeting, setScore,
};
