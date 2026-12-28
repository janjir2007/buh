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

// Тэнцвэл ижил байр (4, 4, 6). level: зөвхөн улсын / аймгийн цолтой бөхчүүд дунд байр эзлүүлнэ.
async function getRanking({ year: asked, level } = {}) {
  const year = asked ?? await rankingYear();
  const totals = new Map((await select(totalsSql, range(year))).map((r) => [r.id, r.total]));
  const wrestlers = (await Wrestler.findAll({ where: { id: [...totals.keys()] }, include: ['title'] }))
    .filter((w) => !level || w.title?.level === level);
  const entries = await PointEntry.findAll({
    where: { wrestlerId: wrestlers.map((w) => w.id), ...yearWhere(year) }, order: [['date', 'ASC'], ['id', 'ASC']],
  });
  const rows = wrestlers
    .map((w) => ({ wrestler: card(w), total: totals.get(w.id) }))
    .sort((a, b) => b.total - a.total || a.wrestler.name.localeCompare(b.wrestler.name, 'mn'));
  const items = rows.map((r) => ({
    rank: rows.findIndex((x) => x.total === r.total) + 1,
    ...r,
    history: entries.filter((e) => e.wrestlerId === r.wrestler.id).map(({ date, points }) => ({ date, points })),
  }));
  return { year, currentYear: currentYear(), items };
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

module.exports = { getRanking, rankOf, pointHistory, rankingYear };
