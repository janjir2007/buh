const { Op, QueryTypes } = require('sequelize');
const { sequelize, PointEntry, Wrestler } = require('../models');
const { currentYear, pickYear } = require('./seasons');
const { card } = require('./views');

const select = (sql, replacements = {}) => sequelize.query(sql, { type: QueryTypes.SELECT, replacements });

async function rankingYear() {
  const rows = await select('SELECT DISTINCT EXTRACT(YEAR FROM date)::int AS year FROM point_entries WHERE points > 0');
  return pickYear(rows.map((r) => r.year));
}

const totalsSql = `SELECT wrestler_id AS id, SUM(points)::int AS total FROM point_entries
  WHERE date >= :from AND date <= :to GROUP BY wrestler_id HAVING SUM(points) > 0`;
const range = (year) => ({ from: `${year}-01-01`, to: `${year}-12-31` });

const byName = new Intl.Collator('mn');

// Тэнцвэл ижил байр (4, 4, 6). level: зөвхөн улсын / аймгийн цолтой бөхчүүд дунд байр эзлүүлнэ.
async function getRanking({ year: asked, level } = {}) {
  const year = asked ?? await rankingYear();
  const rows = await ranked(await select(totalsSql, range(year)), level);
  const history = new Map(rows.map((r) => [r.wrestler.id, []]));
  const entries = await PointEntry.findAll({
    where: { wrestlerId: [...history.keys()], ...yearWhere(year) }, attributes: ['wrestlerId', 'date', 'points'], order: [['date', 'ASC'], ['id', 'ASC']], raw: true,
  });
  for (const { wrestlerId, date, points } of entries) history.get(wrestlerId).push({ date, points });
  return { year, currentYear: currentYear(), items: rows.map((r) => ({ ...r, history: history.get(r.wrestler.id) })) };
}

// Нүүр хуудас байнга ачаалдаг: эхний n-д багтах оноотой бөхийг л уншина
async function topRanking(n) {
  const year = await rankingYear();
  const totals = await select(totalsSql, range(year));
  const least = totals.map((r) => r.total).sort((a, b) => b - a)[n - 1] ?? 0;
  const rows = await ranked(totals.filter((r) => r.total >= least));
  return { year, currentYear: currentYear(), top: rows.slice(0, n) };
}

async function ranked(totals, level) {
  const total = new Map(totals.map((r) => [r.id, r.total]));
  const wrestlers = (await Wrestler.findAll({ where: { id: [...total.keys()] }, include: ['title'] }))
    .filter((w) => !level || w.title?.level === level);
  const rows = wrestlers
    .map((w) => ({ rank: 0, wrestler: card(w), total: total.get(w.id) }))
    .sort((a, b) => b.total - a.total || byName.compare(a.wrestler.name, b.wrestler.name));
  rows.forEach((r, i) => { r.rank = i && rows[i - 1].total === r.total ? rows[i - 1].rank : i + 1; });
  return rows;
}

function yearWhere(year) {
  const { from, to } = range(year);
  return { date: { [Op.between]: [from, to] } };
}

// Бөхийн хуудас, бөхийн нүүрний байр: чансаатай яг ижил жил. Тэр жил оноогүй бол rank = null.
async function rankOf(wrestlerId) {
  const year = await rankingYear();
  const [row] = await select(`WITH t AS (${totalsSql}), r AS (SELECT id, total, RANK() OVER (ORDER BY total DESC)::int AS rank FROM t)
    SELECT rank, total FROM r WHERE id = :wrestlerId`, { ...range(year), wrestlerId });
  return { year, rank: row?.rank ?? null, total: row?.total ?? 0 };
}

async function pointHistory(wrestlerId, year) {
  const rows = await PointEntry.findAll({
    where: { wrestlerId, ...yearWhere(year) }, include: ['tournament'], order: [['date', 'ASC'], ['id', 'ASC']],
  });
  return rows.map((e) => ({ date: e.date, points: e.points, tournament: e.tournament?.name ?? null }));
}

module.exports = { getRanking, topRanking, rankOf, pointHistory, rankingYear };
