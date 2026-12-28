const { Match, PointEntry, PointRule } = require('../models');

// Нэг тэмцээнд авах нийт оноо = давсан давааны оноо + оролцооны нэмэгдэл
function total(rule, roundsWon) {
  if (roundsWon < 1 || roundsWon < rule.firstPaidRound) return 0;
  const table = rule.pointsByRoundsWon;
  // Хүснэгтээс олон даваатай тэмцээнд хамгийн дээд оноог өгнө
  const top = Math.max(...Object.keys(table).map(Number));
  return (table[Math.min(roundsWon, top)] ?? 0) + rule.participationBonus;
}

// Дүрмийн хүснэгт: апп "хэдэн даваа → хэдэн оноо"-г эндээс харуулна
const totals = (rule) => Object.fromEntries(
  Object.keys(rule.pointsByRoundsWon).map((r) => [r, total(rule, Number(r))]),
);

// Бөх бүрийн давсан даваа: Map(wrestlerId → тоо). Барилдсан боловч даваагүй бол 0.
function roundsWon(matches, byeCounts = true) {
  const won = new Map();
  for (const m of matches) {
    for (const id of [m.redId, m.blueId]) if (id && !won.has(id)) won.set(id, 0);
    if (m.winnerId && (byeCounts || !m.bye)) won.set(m.winnerId, won.get(m.winnerId) + 1);
  }
  return won;
}

// Зөвхөн bracket.finish дотроос, тэмцээний мөр түгжээтэй үед дуудна.
// (wrestler_id, tournament_id) unique тул хоёр дахь удаад DB өөрөө зогсооно.
async function award(tournament, transaction) {
  const rule = await PointRule.findByPk(tournament.pointRuleId, { transaction });
  const matches = await Match.findAll({ where: { tournamentId: tournament.id }, transaction });
  const rows = [...roundsWon(matches, rule.byeCounts)]
    .map(([wrestlerId, rounds]) => ({
      wrestlerId, tournamentId: tournament.id, date: tournament.date, roundsWon: rounds, points: total(rule, rounds), source: 'match',
    }))
    .filter((r) => r.points > 0);
  await PointEntry.bulkCreate(rows, { transaction });
  return rows.length;
}

module.exports = { total, totals, roundsWon, award };
