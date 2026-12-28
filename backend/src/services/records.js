const { QueryTypes } = require('sequelize');
const { sequelize } = require('../models');
const { pickYear } = require('./seasons');

// Жилийн дүн = импортолсон (SeasonRecord) + апп дээр барилдсан (Match).
// Match-аас тухай бүр тоолно, хаана ч нэмж хадгалахгүй: дүн буцаах, дахин дуусгах үед давхар тоологдохгүй.
// Чөлөөтэй давсан (bye), цуцлагдсан тэмцээний барилдаан тооцохгүй.
const SQL = `SELECT year, SUM(wins)::int AS wins, SUM(losses)::int AS losses FROM (
    SELECT year, wins, losses FROM season_records WHERE wrestler_id = :id
    UNION ALL
    SELECT EXTRACT(YEAR FROM t.date)::int, (m.winner_id = :id)::int, (m.winner_id <> :id)::int
    FROM matches m JOIN tournaments t ON t.id = m.tournament_id
    WHERE :id IN (m.red_id, m.blue_id) AND m.status = 'done' AND NOT m.bye AND t.status <> 'cancelled'
  ) x GROUP BY year HAVING SUM(wins) + SUM(losses) > 0`;

// Тухайн бөхийн энэ жилийн дүн. Энэ жил хараахан барилдаагүй бол барилдсан хамгийн сүүлийн жил.
async function seasonRecord(id) {
  const rows = await sequelize.query(SQL, { type: QueryTypes.SELECT, replacements: { id } });
  const year = pickYear(rows.map((r) => r.year));
  const { wins, losses } = rows.find((r) => r.year === year) ?? { wins: 0, losses: 0 };
  return { year, bouts: wins + losses, wins, losses };
}

module.exports = { seasonRecord };
