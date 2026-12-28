const { Op } = require('sequelize');
const { Entry, Match, PointRule, Tournament } = require('../models');
const { MAX_TOURNAMENT_SIZE } = require('../config/constants');
const { lockTournament } = require('./bracket');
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

// Нэг тэмцээний бүтэн явц. view: барилдааны хэлбэр (админд нэмэлт талбартай)
async function progress(t, view = matchView) {
  const rows = await matchesOf(t.id);
  // Цуцлагдсан тэмцээнд "одоо барилдаж байна" гэж харуулахгүй
  const now = rows.filter((m) => t.status === 'live' && m.round === t.currentRound);
  const wrestlers = rows.filter((m) => m.round === 1).reduce((n, m) => n + (m.bye ? 1 : 2), 0);
  const losses = rows.filter((m) => m.status === 'done' && !m.bye).length;
  const rounds = [...new Set(rows.map((m) => m.round))].map((round) => {
    const matches = rows.filter((m) => m.round === round);
    return { round, total: matches.length, done: matches.filter((m) => m.status === 'done').length, matches: matches.map(view) };
  });
  const finished = rows.filter((m) => m.resultNo).sort((a, b) => b.resultNo - a.resultNo);
  return {
    wrestlers,
    remaining: wrestlers - losses,
    totalRounds: wrestlers ? Math.ceil(Math.log2(wrestlers)) : 0,
    live: now.filter((m) => m.status === 'live').map(view),
    next: now.filter((m) => m.status === 'pending').map(view),
    lastResults: finished.slice(0, 5).map(view),
    rounds,
    lastResultId: finished[0]?.id ?? null,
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
