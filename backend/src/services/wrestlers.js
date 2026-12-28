const { Op } = require('sequelize');
const { Match, NaadamResult, Title, WrestlerTitle } = require('../models');
const { card, titleView } = require('./views');
const { sides } = require('./tournaments');

const played = (id) => ({ [Op.or]: [{ redId: id }, { blueId: id }], bye: false });

// Бөхийн талаас харсан барилдаан: өрсөлдөгч, ялсан эсэх
const bout = (id) => (m) => ({
  id: m.id,
  round: m.round,
  opponent: card(m.redId === id ? m.blue : m.red),
  won: m.winnerId === id,
  tournament: { id: m.tournament.id, name: m.tournament.name, date: m.tournament.date },
});

async function bouts(id, { limit = 10, tournamentId } = {}) {
  const rows = await Match.findAll({
    where: { ...played(id), status: 'done', ...(tournamentId && { tournamentId }) },
    include: [...sides, { association: 'tournament', where: { status: { [Op.ne]: 'cancelled' } } }],
    order: [['finishedAt', 'DESC'], ['id', 'DESC']],
    limit,
  });
  return rows.map(bout(id));
}

// Явагдаж буй тэмцээн дэх байдал: Map(id → { state, round, tournamentId, wins }).
// wins: энэ тэмцээнд хэдэн бөх хаясан (чөлөөтэй давсан орохгүй).
// live = барилдаж байна, next = дараагийн барилдаан нь тодорсон, advanced = давсан, өрсөлдөгч тодроогүй, out = хасагдсан
async function standings(ids) {
  const rows = await Match.findAll({
    where: { [Op.or]: [{ redId: ids }, { blueId: ids }] },
    include: [{ association: 'tournament', where: { status: 'live' }, attributes: ['confirmedRound'] }],
    order: [['tournamentId', 'ASC'], ['round', 'ASC']],
  });
  const out = new Map();
  for (const m of rows) {
    if (m.round > m.tournament.confirmedRound) continue; // батлаагүй оноолт нууц
    for (const id of [m.redId, m.blueId]) {
      if (!ids.includes(id)) continue;
      const won = m.winnerId === id;
      const state = m.status === 'live' ? 'live' : m.status === 'pending' ? 'next' : won ? 'advanced' : 'out';
      const before = out.get(id);
      const sameCup = before?.tournamentId === m.tournamentId;
      out.set(id, { state, round: state === 'advanced' ? m.round + 1 : m.round, tournamentId: m.tournamentId, wins: (sameCup ? before.wins : 0) + (won && !m.bye ? 1 : 0) });
    }
  }
  return out;
}

async function titlesOf(wrestlerId) {
  const rows = await WrestlerTitle.findAll({ where: { wrestlerId }, include: ['title'], order: [['year', 'DESC'], ['id', 'DESC']] });
  return rows.map((r) => ({ id: r.id, year: r.year, naadam: r.naadam, title: titleView(r.title) }));
}

async function naadamOf(wrestlerId) {
  const rows = await NaadamResult.findAll({ where: { wrestlerId }, order: [['year', 'DESC']] });
  return rows.map(({ year, rounds }) => ({ year, rounds }));
}

// Одоогийнхоос дараагийн цол, түүний болзол
async function nextTitle(wrestler) {
  const t = await Title.findOne({ where: { order: { [Op.gt]: wrestler.title?.order ?? 0 } }, order: [['order', 'ASC']] });
  if (!t) return null;
  const best = await NaadamResult.max('rounds', { where: { wrestlerId: wrestler.id } });
  return { ...titleView(t), requirement: t.requirement, naadamRounds: t.naadamRounds, bestNaadamRounds: best ?? null };
}

module.exports = { bouts, standings, titlesOf, naadamOf, nextTitle };
