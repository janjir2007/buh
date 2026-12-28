const { Op } = require('sequelize');
const { Entry, Match, PointRule, Tournament } = require('../models');
const { MAX_TOURNAMENT_SIZE } = require('../config/constants');
const { drawKey, hasStarted, lockTournament } = require('./bracket');
const { approvedCount } = require('./requests');
const { matchView, tournamentView } = require('./views');
const { bad, conflict } = require('./errors');
const { today } = require('./dates');
const { validate } = require('./validate');
const audit = require('./audit');
const tx = require('./tx');

const sides = ['red', 'blue'].map((association) => ({ association, include: ['title'] }));
const withChampion = [{ association: 'champion', include: ['title'] }];
const PUBLIC = { [Op.ne]: 'draft' };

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

const matchesOf = (tournamentId, where = {}) => Match.findAll({
  where: { tournamentId, ...where }, include: sides, order: [['round', 'ASC'], ['position', 'ASC']],
});

// Нэг тэмцээний явц. Нийтэд зөвхөн батлагдсан даваа гарна.
// admin: батлаагүй оноолтыг ч харна, view нь нэмэлт талбартай.
// onlyCurrent: 5 секунд тутмын шинэчлэлтэд зөвхөн одоогийн даваа (1024 бөхтэй тэмцээн хөнгөн байна).
async function progress(t, { view = matchView, admin = false, onlyCurrent = false } = {}) {
  const all = await Match.findAll({
    where: { tournamentId: t.id }, attributes: ['id', 'round', 'position', 'redId', 'blueId', 'status', 'bye', 'resultNo'], order: [['round', 'ASC'], ['position', 'ASC']], raw: true,
  });
  const wrestlers = all.filter((m) => m.round === 1).reduce((n, m) => n + (m.bye ? 1 : 2), 0);
  const losses = all.filter((m) => m.status === 'done' && !m.bye).length;
  const results = all.filter((m) => m.resultNo).sort((a, b) => b.resultNo - a.resultNo);
  const round = t.currentRound || 1;
  const visible = all.filter((m) => (admin || m.round <= t.confirmedRound) && (!onlyCurrent || m.round === round));
  const last = results.slice(0, onlyCurrent ? 1 : 5).map((m) => m.id);
  const ids = [...new Set([...visible.map((m) => m.id), ...last])];
  const full = new Map((ids.length ? await matchesOf(t.id, { id: ids }) : []).map((m) => [m.id, view(m)]));
  // Цуцлагдсан тэмцээнд "одоо барилдаж байна" гэж харуулахгүй
  const now = visible.filter((m) => t.status === 'live' && m.round === t.currentRound);
  const pick = (status) => now.filter((m) => m.status === status).map((m) => full.get(m.id));
  const common = {
    wrestlers,
    remaining: wrestlers - losses,
    totalRounds: wrestlers ? Math.ceil(Math.log2(wrestlers)) : 0,
    live: pick('live'),
    next: pick('pending'),
    lastResults: last.map((id) => full.get(id)),
    rounds: [...new Set(visible.map((m) => m.round))].map((r) => {
      const matches = visible.filter((m) => m.round === r);
      return { round: r, total: matches.length, done: matches.filter((m) => m.status === 'done').length, matches: matches.map((m) => full.get(m.id)) };
    }),
  };
  if (!admin) return common;
  const current = all.filter((m) => m.round === round);
  const started = hasStarted(current);
  const lastResult = results[0] ? full.get(results[0].id) : null;
  return {
    ...common,
    drawn: all.length > 0,
    drawKey: current.length ? drawKey(current) : null,
    roundStarted: started,
    lastResult,
    canUndo: t.status === 'live' && Boolean(lastResult) && (lastResult.round === t.currentRound || !started),
    finalDone: t.status === 'live' && current.length === 1 && current[0].status === 'done',
  };
}

// Жагсаалтад зөвшөөрсөн бөхийн тоог нэмнэ
async function withCounts(list) {
  const rows = await Entry.findAll({ where: { tournamentId: list.map((t) => t.id), status: 'approved' }, attributes: ['tournamentId'], raw: true });
  return list.map((t) => ({ ...tournamentView(t), registered: rows.filter((r) => r.tournamentId === t.id).length }));
}

const liveTournament = () => Tournament.findOne({ where: { status: 'live' }, include: withChampion, order: [['startedAt', 'DESC']] });

const upcoming = () => Tournament.findAll({
  where: { status: ['registration', 'closed'], date: { [Op.gte]: today() } }, order: [['date', 'ASC'], ['id', 'ASC']],
});

module.exports = {
  PUBLIC, sides, withChampion, ACTIONS, create, update, transition, remove, matchesOf, progress, withCounts, liveTournament, upcoming,
};
