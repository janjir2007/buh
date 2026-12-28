const { Op } = require('sequelize');
const { Entry, Match, PointRule, Tournament, TournamentReminder } = require('../models');
const { MAX_TOURNAMENT_SIZE } = require('../config/constants');
const { drawKey, hasStarted, lockTournament } = require('./bracket');
const { approvedCount } = require('./requests');
const { card, matchView, tournamentView } = require('./views');
const { bad, conflict, notFound } = require('./errors');
const { today } = require('./dates');
const { validate } = require('./validate');
const audit = require('./audit');
const tx = require('./tx');

const sides = ['red', 'blue'].map((association) => ({ association, include: ['title'] }));
const withChampion = [{ association: 'champion', include: ['title'] }];
const PUBLIC = { [Op.ne]: 'draft' };
const UPCOMING = ['registration', 'closed'];

const schema = {
  name: { label: 'Тэмцээний нэр', required: true, max: 120 },
  date: { label: 'Болох өдөр', type: 'date', required: true },
  registrationOpensAt: { label: 'Бүртгэл нээх өдөр', type: 'date', nullable: true },
  registrationClosesAt: { label: 'Бүртгэл хаах өдөр', type: 'date', nullable: true },
  location: { label: 'Байршил', required: true },
  size: { label: 'Бөхийн тоо', type: 'int', required: true, min: 2, max: MAX_TOURNAMENT_SIZE },
  pointRuleId: { label: 'Хэн оролцох', type: 'int', required: true },
};

async function check(t, transaction) {
  const { date, registrationOpensAt: opens, registrationClosesAt: closes } = t;
  if (closes && closes > date) throw bad('Бүртгэл хаах өдөр тэмцээний өдрөөс хойш байж болохгүй.');
  if (opens && opens > (closes ?? date)) throw bad('Бүртгэл нээх өдөр хаах өдрөөс хойш байж болохгүй.');
  if (!await PointRule.findByPk(t.pointRuleId, { transaction })) throw bad('Онооны дүрэм буруу байна.');
}

function create(body, admin) {
  const data = validate(body, schema);
  const { publish } = validate(body, { publish: { label: 'Нийтлэх', type: 'bool' } });
  if (data.date < today()) throw bad('Болох өдөр өнгөрсөн байна.');
  return tx(null, async (transaction) => {
    await check(data, transaction);
    const t = await Tournament.create({ ...data, status: publish ? 'registration' : 'draft' }, { transaction });
    await audit(admin, 'create', 'tournament', t.id, { name: t.name, status: t.status }, transaction);
    return t;
  });
}

function update(id, body, admin) {
  const data = validate(body, schema, { partial: true });
  return tx(null, async (transaction) => {
    const t = await lockTournament(id, transaction);
    // Эхэлсэн тэмцээний зөвхөн нэр, байршлыг засна: огноо, дүрэм нь оноо, чансаанд нөлөөлнө
    const running = !['draft', 'registration', 'closed'].includes(t.status);
    if (['finished', 'cancelled'].includes(t.status)) throw conflict('Дууссан тэмцээнийг засах боломжгүй.');
    if (running && Object.keys(data).some((k) => !['name', 'location'].includes(k) && data[k] !== t[k])) {
      throw conflict('Эхэлсэн тэмцээний зөвхөн нэр, байршлыг засна.');
    }
    t.set(data);
    if (!running) await check(t, transaction);
    if (t.changed('size') && await approvedCount(t.id, transaction) > t.size) {
      throw conflict('Зөвшөөрсөн бөхийн тооноос бага болгох боломжгүй.');
    }
    const fields = t.changed() || [];
    await t.save({ transaction });
    await audit(admin, 'update', 'tournament', t.id, { fields }, transaction);
    return t;
  });
}

// draw, start, finish нь bracket.js-д
const ACTIONS = {
  publish: { from: ['draft'], to: 'registration' },
  close: { from: ['registration'], to: 'closed' },
  reopen: { from: ['closed'], to: 'registration' },
  // Ноорогийг цуцлахгүй, устгана
  cancel: { from: ['registration', 'closed', 'live'], to: 'cancelled' },
};

function transition(id, action, admin) {
  const { from, to } = ACTIONS[action];
  return tx(null, async (transaction) => {
    const t = await lockTournament(id, transaction);
    if (!from.includes(t.status)) throw conflict('Тэмцээний одоогийн төлөвт энэ үйлдлийг хийх боломжгүй.');
    // Дахин нээвэл хийсэн оноолт хүчингүй
    if (action === 'reopen') await Match.destroy({ where: { tournamentId: id }, transaction });
    if (action === 'cancel') await TournamentReminder.destroy({ where: { tournamentId: id }, transaction });
    await t.update({ status: to }, { transaction });
    await audit(admin, action, 'tournament', id, {}, transaction);
    return t;
  });
}

function remove(id, admin) {
  return tx(null, async (transaction) => {
    const t = await lockTournament(id, transaction);
    if (t.status !== 'draft') throw conflict('Нийтэлсэн тэмцээнийг устгахгүй, цуцална.');
    await t.destroy({ transaction });
    await audit(admin, 'delete', 'tournament', id, { name: t.name }, transaction);
  });
}

// Сануулга асаах, унтраах. Асаахдаа тэмцээнийг түгжинэ: яг тэр үед цуцлагдвал сануулга үлдэхгүй.
function setReminder(userId, tournamentId, on) {
  return tx(null, async (transaction) => {
    if (on) {
      const t = await lockTournament(tournamentId, transaction);
      if (t.status === 'draft') throw notFound('Тэмцээн олдсонгүй.');
      if (!UPCOMING.includes(t.status) || t.date < today()) throw conflict('Энэ тэмцээнд сануулга тавих боломжгүй.');
      await TournamentReminder.bulkCreate([{ userId, tournamentId }], { ignoreDuplicates: true, transaction });
    } else {
      await TournamentReminder.destroy({ where: { userId, tournamentId }, transaction });
    }
    return { on };
  });
}

async function remindersOf(userId) {
  const rows = await TournamentReminder.findAll({
    where: { userId }, include: [{ association: 'tournament', where: { status: UPCOMING, date: { [Op.gte]: today() } } }],
    order: [[{ model: Tournament, as: 'tournament' }, 'date', 'ASC'], ['id', 'ASC']],
  });
  return rows.map(({ tournament: t }) => ({ tournament: { id: t.id, name: t.name, date: t.date } }));
}

const matchesOf = (tournamentId, where = {}) => Match.findAll({
  where: { tournamentId, ...where }, include: sides, order: [['round', 'ASC'], ['position', 'ASC']],
});

const fullMatches = async (t, ids, view) => new Map(
  (ids.length ? await matchesOf(t.id, { id: [...new Set(ids)] }) : []).map((m) => [m.id, view(m)]),
);
const isDone = (m) => m.status === 'done';

// Бүх барилдааны хөнгөн мөр ба тоо. Бөхийн мэдээллийг зөвхөн хэрэгтэй барилдаанд нь дараа ачаална.
async function skeleton(t) {
  const all = await Match.findAll({
    where: { tournamentId: t.id }, attributes: ['id', 'round', 'position', 'redId', 'blueId', 'status', 'bye', 'resultNo'], order: [['round', 'ASC'], ['position', 'ASC']], raw: true,
  });
  const wrestlers = all.filter((m) => m.round === 1).reduce((n, m) => n + (m.bye ? 1 : 2), 0);
  return {
    all,
    results: all.filter((m) => m.resultNo).sort((a, b) => b.resultNo - a.resultNo),
    counts: {
      wrestlers,
      remaining: wrestlers - all.filter((m) => isDone(m) && !m.bye).length,
      totalRounds: wrestlers ? Math.ceil(Math.log2(wrestlers)) : 0,
    },
  };
}

const roundsOf = (matches) => [...new Set(matches.map((m) => m.round))].map((r) => {
  const rows = matches.filter((m) => m.round === r);
  return { round: r, total: rows.length, done: rows.filter(isDone).length };
});

// Нийтэд: тойм, дээр нь asked өгвөл нэг давааны бүх барилдаан ('current' эсвэл дугаар).
// Зөвхөн батлагдсан даваа: батлаагүй оноолт байгаа үед "одоогийн" нь өмнөх даваа хэвээр.
// Апп 5 секунд тутам ачаалдаг тул next, lastResults цөөн байна.
const SHORT = 3;
async function publicProgress(t, asked) {
  const { all, results, counts } = await skeleton(t);
  const shown = Math.min(t.currentRound, t.confirmedRound);
  const visible = all.filter((m) => m.round <= shown);
  const round = asked === 'current' ? shown : asked;
  if (round > shown) throw notFound('Энэ давааны оноолт хараахан гараагүй байна.');
  const current = visible.filter((m) => m.round === shown);
  // Цуцлагдсан тэмцээнд "одоо барилдаж байна" гэж харуулахгүй
  const pick = (status) => (t.status === 'live' ? current.filter((m) => m.status === status) : []);
  const finalMatch = t.status === 'live' && current.length === 1 && isDone(current[0]) ? current[0] : null;
  const live = pick('live');
  const pending = pick('pending');
  const next = pending.slice(0, SHORT);
  const last = results.slice(0, SHORT);
  const listed = round ? visible.filter((m) => m.round === round) : [];
  const full = await fullMatches(t, [...live, ...next, ...last, ...listed].map((m) => m.id), matchView);
  const views = (rows) => rows.map((m) => full.get(m.id));
  return {
    ...counts,
    counts: shown ? { round: shown, total: current.length, done: current.filter(isDone).length, live: live.length, pending: pending.length } : null,
    live: views(live),
    next: views(next),
    lastResults: views(last),
    // Финал дууссан: ажилтан "Тэмцээн дуусгах" дарахаас өмнө ч ялагчийг харуулна
    finalWinner: t.champion ? card(t.champion) : finalMatch && card((await Match.findByPk(finalMatch.id, { include: [{ association: 'winner', include: ['title'] }] })).winner),
    ...(asked !== undefined && {
      rounds: roundsOf(visible),
      round: round ? { ...roundsOf(listed)[0], matches: views(listed) } : null,
    }),
  };
}

// Админд: батлаагүй оноолтыг ч харна, view нь нэмэлт талбартай.
// onlyCurrent: 5 секунд тутмын шинэчлэлтэд зөвхөн одоогийн даваа. Барилдаан бүр хариунд нэг удаа (lastResult-аас бусад нь).
async function adminProgress(t, { view, onlyCurrent = false }) {
  const { all, results, counts } = await skeleton(t);
  const round = t.currentRound || 1;
  const visible = all.filter((m) => !onlyCurrent || m.round === round);
  const full = await fullMatches(t, [...visible, ...results.slice(0, 1)].map((m) => m.id), view);
  const current = all.filter((m) => m.round === round);
  const started = hasStarted(current);
  const lastResult = results[0] ? full.get(results[0].id) : null;
  return {
    ...counts,
    rounds: roundsOf(visible).map((r) => ({ ...r, matches: visible.filter((m) => m.round === r.round).map((m) => full.get(m.id)) })),
    drawn: all.length > 0,
    drawKey: current.length ? drawKey(current) : null,
    roundStarted: started,
    lastResult,
    canUndo: t.status === 'live' && Boolean(lastResult) && (lastResult.round === t.currentRound || !started),
    finalDone: t.status === 'live' && current.length === 1 && isDone(current[0]),
  };
}

// Жагсаалтад зөвшөөрсөн бөхийн тоог нэмнэ
async function withCounts(list) {
  const rows = await Entry.findAll({ where: { tournamentId: list.map((t) => t.id), status: 'approved' }, attributes: ['tournamentId'], raw: true });
  return list.map((t) => ({ ...tournamentView(t), registered: rows.filter((r) => r.tournamentId === t.id).length }));
}

// Нүүрний тэмцээн: явагдаж буй, эсвэл өнөөдөр дууссан (түрүү бөхийг тэр өдөртөө харуулна)
async function homeTournament() {
  const live = await Tournament.findOne({ where: { status: 'live' }, include: withChampion, order: [['startedAt', 'DESC']] });
  if (live) return live;
  const last = await Tournament.findOne({
    where: { status: 'finished', finishedAt: { [Op.ne]: null } }, include: withChampion, order: [['finishedAt', 'DESC']],
  });
  return last && today(last.finishedAt) === today() ? last : null;
}

const upcoming = () => Tournament.findAll({
  where: { status: UPCOMING, date: { [Op.gte]: today() } }, order: [['date', 'ASC'], ['id', 'ASC']],
});

module.exports = {
  PUBLIC, sides, withChampion, ACTIONS, create, update, transition, remove, matchesOf, publicProgress, adminProgress, withCounts, homeTournament, upcoming, setReminder, remindersOf,
};
