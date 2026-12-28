const { Op } = require('sequelize');
const { Match, NaadamResult, Title, WrestlerTitle } = require('../models');
const { clock, isToday, today } = require('./dates');
const { card, titleView } = require('./views');
const { sides } = require('./tournaments');

const played = (id) => ({ [Op.or]: [{ redId: id }, { blueId: id }], bye: false });

// Бөхийн талаас харсан барилдаан: өрсөлдөгч, ялсан эсэх
const bout = (id) => (m) => ({
  id: m.id,
  round: m.round,
  opponent: card(m.redId === id ? m.blue : m.red),
  won: m.winnerId === id,
  // Хоёр өдрийн тэмцээнд тэмцээний огнооноос өөр байж болно
  date: m.finishedAt ? today(m.finishedAt) : m.tournament.date,
  tournament: { id: m.tournament.id, name: m.tournament.name, date: m.tournament.date },
});

// Энэ тэмцээнд хэнийг ялсан. onlyToday: бүгд өнөөдрийнх бол апп "Өнөөдөр", үгүй бол "Энэ тэмцээнд" гэнэ.
async function beatenIn(id, tournamentId) {
  const beatenToday = (await bouts(id, { tournamentId, limit: 20 })).filter((b) => b.won);
  return { beatenToday, onlyToday: beatenToday.every((b) => b.date === today()) };
}

async function bouts(id, { limit = 10, tournamentId } = {}) {
  const rows = await Match.findAll({
    where: { ...played(id), status: 'done', ...(tournamentId && { tournamentId }) },
    include: [...sides, { association: 'tournament', where: { status: { [Op.ne]: 'cancelled' } } }],
    order: [['finishedAt', 'DESC'], ['id', 'DESC']],
    limit,
  });
  return rows.map(bout(id));
}

// Ганц барилдаантай даваа = финал: Set("тэмцээн:даваа")
async function finalRounds(tournamentIds) {
  if (!tournamentIds.length) return new Set();
  const sizes = await Match.count({ where: { tournamentId: [...new Set(tournamentIds)] }, group: ['tournamentId', 'round'] });
  return new Set(sizes.filter((s) => Number(s.count) === 1).map((s) => `${s.tournamentId}:${s.round}`));
}

// Явагдаж буй тэмцээн дэх байдал: Map(id → { state, round, tournamentId, wins, onlyToday }).
// wins: энэ тэмцээнд хэдэн бөх хаясан (чөлөөтэй давсан орохгүй). onlyToday: бүгд өнөөдрийнх.
// live = барилдаж байна, next = дараагийн барилдаан нь тодорсон, advanced = давсан, өрсөлдөгч тодроогүй, out = хасагдсан,
// champion = финалд ялсан, ажилтан тэмцээнийг хараахан дуусгаагүй (round нь финалын даваа)
async function standings(ids) {
  const rows = await Match.findAll({
    where: { [Op.or]: [{ redId: ids }, { blueId: ids }] },
    include: [{ association: 'tournament', where: { status: 'live' }, attributes: ['confirmedRound'] }],
    order: [['tournamentId', 'ASC'], ['round', 'ASC']],
  });
  const finals = await finalRounds(rows.map((m) => m.tournamentId));
  const out = new Map();
  for (const m of rows) {
    if (m.round > m.tournament.confirmedRound) continue; // батлаагүй оноолт нууц
    for (const id of [m.redId, m.blueId]) {
      if (!ids.includes(id)) continue;
      const won = m.winnerId === id;
      const after = finals.has(`${m.tournamentId}:${m.round}`) ? 'champion' : 'advanced';
      const state = m.status === 'live' ? 'live' : m.status === 'pending' ? 'next' : won ? after : 'out';
      const before = out.get(id);
      const { wins, onlyToday } = before?.tournamentId === m.tournamentId ? before : { wins: 0, onlyToday: true };
      const counts = won && !m.bye;
      out.set(id, {
        state,
        round: state === 'advanced' ? m.round + 1 : m.round,
        tournamentId: m.tournamentId,
        wins: wins + (counts ? 1 : 0),
        onlyToday: onlyToday && (!counts || isToday(m.finishedAt)),
      });
    }
  }
  return out;
}

// Явагдаж буй (өнөөдөр дууссан) тэмцээний ялалтууд: Map(id → [{ matchId, round, final, finishedAt, count, onlyToday }]), эрт нь эхэндээ.
// Чөлөөтэй давсан орохгүй. onlyToday: тэр тэмцээний ялалтууд нь бүгд өнөөдрийнх, count нь өнөөдрийн хэд дэх;
// үгүй бол count нь тэр тэмцээний хэд дэх ("Энэ тэмцээнд").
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
    order: [['finishedAt', 'ASC'], ['id', 'ASC']],
  })).filter((m) => m.tournament.status === 'live' || isToday(m.tournament.finishedAt));
  if (!rows.length) return out;
  const finals = await finalRounds(rows.map((m) => m.tournamentId));
  for (const m of rows) {
    const upTo = rows.filter((x) => x.winnerId === m.winnerId).slice(0, out.get(m.winnerId).length + 1);
    const cup = upTo.filter((x) => x.tournamentId === m.tournamentId);
    const onlyToday = cup.every((x) => isToday(x.finishedAt));
    out.get(m.winnerId).push({
      matchId: m.id,
      round: m.round,
      final: finals.has(`${m.tournamentId}:${m.round}`),
      finishedAt: m.finishedAt,
      count: (onlyToday ? upTo.filter((x) => isToday(x.finishedAt)) : cup).length,
      onlyToday,
    });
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

module.exports = { bouts, beatenIn, standings, winsToday, titlesOf, naadamOf, nextTitle };
