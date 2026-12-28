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

// Байрыг бүх жагсаалт дээр тооцоод дараа нь хуудасладаг: тэнцвэл ижил байр (4, 4, 6) хуудасны зааг дээр ч зөв.
// Тэнцсэн бөхчүүдийн дараалал тогтмол (нэр, id): хуудас хооронд хэн ч давхардахгүй.
// level: зөвхөн улсын / аймгийн цолтой бөхчүүд дунд байр эзлүүлнэ.
async function getRanking({ year: asked, level, limit = null, offset = 0 } = {}) {
  const year = asked ?? await rankingYear();
  const from = `FROM (${totalsSql}) t JOIN wrestlers w ON w.id = t.id LEFT JOIN titles ON titles.id = w.title_id
    ${level ? 'WHERE titles.level = :level' : ''}`;
  const args = { ...range(year), level, limit, offset };
  const [[{ count }], rows] = await Promise.all([
    select(`SELECT COUNT(*)::int AS count ${from}`, args),
    select(`SELECT t.id, t.total, RANK() OVER (ORDER BY t.total DESC)::int AS rank ${from}
      ORDER BY t.total DESC, w.name, w.id LIMIT :limit OFFSET :offset`, args),
  ]);
  const found = await Wrestler.findAll({ where: { id: rows.map((r) => r.id) }, include: ['title'] });
  const cards = new Map(found.map((w) => [w.id, card(w)]));
  return {
    year, currentYear: currentYear(), total: count, items: rows.map(({ id, rank, total }) => ({ rank, wrestler: cards.get(id), total })),
  };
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
