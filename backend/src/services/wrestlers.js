const { Op } = require('sequelize');
const { Match, NaadamResult, Title, WrestlerTitle } = require('../models');
const { clock, today } = require('./dates');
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

// Өнөөдрийн ялалтууд: Map(id → [{ matchId, round, final, finishedAt }]), эрт нь эхэндээ. Чөлөөтэй давсан орохгүй.
// Апп шинэ ялалт, буцаасан дүнг matchId-аар ялгана. Дууссан тэмцээнийх тэр өдөртөө үлдэнэ (финалын ялалт алдагдахгүй).
async function winsToday(ids) {
  const out = new Map(ids.map((id) => [id, []]));
  const dayAgo = new Date(clock.now().getTime() - 24 * 3600 * 1000);
  const rows = (await Match.findAll({
    where: { winnerId: ids, status: 'done', bye: false },
    include: [{
      association: 'tournament', attributes: ['status', 'finishedAt'],
      where: { [Op.or]: [{ status: 'live' }, { status: 'finished', finishedAt: { [Op.gt]: dayAgo } }] },
    }],
    order: [['tournamentId', 'ASC'], ['round', 'ASC']],
  })).filter((m) => m.tournament.status === 'live' || today(m.tournament.finishedAt) === today());
  if (!rows.length) return out;
  // Ганц барилдаантай даваа = финал
  const sizes = await Match.count({ where: { tournamentId: [...new Set(rows.map((m) => m.tournamentId))] }, group: ['tournamentId', 'round'] });
  const single = new Set(sizes.filter((s) => Number(s.count) === 1).map((s) => `${s.tournamentId}:${s.round}`));
  for (const m of rows) {
    out.get(m.winnerId).push({ matchId: m.id, round: m.round, final: single.has(`${m.tournamentId}:${m.round}`), finishedAt: m.finishedAt });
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

module.exports = { bouts, standings, winsToday, titlesOf, naadamOf, nextTitle };
