// Алтан цомын хариунууд. Нийтэд зөвхөн энд нэрлэсэн талбар гарна: утас, userId хэзээ ч орохгүй.
const { Op } = require('sequelize');
const { Meeting, Season, TeamBout, TeamEntry } = require('../models');
const altan = require('./altan');
const { clock, today, ubNow } = require('./dates');
const { notFound } = require('./errors');
const { card } = require('./views');

const NEXT = 5;
const RESULTS = 3;
const sides = ['home', 'away'].map((association) => ({ association, include: ['team'] }));
const boutSides = ['home', 'away'].map((association) => ({ association, include: ['title'] }));

const seasonView = (s) => ({
  id: s.id,
  name: s.name,
  status: s.status,
  rounds: s.rounds,
  lineupSize: s.lineupSize,
  squadSize: s.squadSize,
  playoffTeams: s.playoffTeams,
  totalBouts: altan.totalBouts(s),
  winningScore: altan.winningScore(s),
});

const teamView = (t) => ({ id: t.id, name: t.name, shortName: t.shortName || t.name, letters: t.letters, color: t.color, logo: t.logo });

const boutView = (b) => ({
  id: b.id,
  round: b.round,
  position: b.position,
  status: b.status,
  home: card(b.home),
  away: card(b.away),
  winnerId: b.winnerId,
  startedAt: b.startedAt,
  finishedAt: b.finishedAt,
});

const meetingView = (m) => ({
  id: m.id, stage: m.stage, round: m.round, status: m.status, startsAt: m.startsAt, location: m.location, home: teamView(m.home.team), away: teamView(m.away.team),
});

// Оноо ба хожсон баг. Ялах оноонд хүрмэгц (бүх барилдаан дуусаагүй ч) хожсон баг тодорно.
function scoreView(m, season, bouts) {
  const score = m.status === 'done' ? { homeScore: m.homeScore, awayScore: m.awayScore } : altan.scoreOf(bouts);
  const need = altan.winningScore(season);
  const won = score.homeScore >= need ? m.home : score.awayScore >= need ? m.away : null;
  return { ...score, winnerTeamId: won && won.teamId };
}

// Явагдаж буй улирал, байхгүй бол хамгийн сүүлд дууссан нь
const currentSeason = async () => await Season.findOne({ where: { status: 'live' } })
  ?? Season.findOne({ where: { status: 'finished' }, order: [['finishedAt', 'DESC'], ['id', 'DESC']] });

async function standings(season, entries) {
  const meetings = await Meeting.findAll({ where: { seasonId: season.id, status: 'done', stage: 'league' }, raw: true });
  const byId = new Map(entries.map((e) => [e.id, e]));
  // Тэнцсэн багууд үргэлж нэг дарааллаар (нэрээр) гарна
  const ids = [...entries].sort((a, b) => a.team.name.localeCompare(b.team.name, 'mn')).map((e) => e.id);
  return altan.table(ids, meetings, season.playoffTeams).map(({ entryId, ...row }) => ({ ...row, team: teamView(byId.get(entryId).team) }));
}

const entriesOf = (seasonId) => TeamEntry.findAll({ where: { seasonId }, include: ['team'], order: [['id', 'ASC']] });

// Одоо явагдаж буй уулзалтууд, оноотой нь
async function liveMeetings(season, where = {}) {
  const rows = await Meeting.findAll({
    where: { seasonId: season.id, status: 'live', ...where }, include: sides, order: [['startsAt', 'ASC'], ['id', 'ASC']],
  });
  const bouts = rows.length ? await TeamBout.findAll({
    where: { meetingId: rows.map((m) => m.id) }, attributes: ['meetingId', 'homeId', 'awayId', 'winnerId'], raw: true,
  }) : [];
  return rows.map((m) => ({ ...meetingView(m), ...scoreView(m, season, bouts.filter((b) => b.meetingId === m.id)) }));
}

// Товлосон, өдөр нь өнгөрөөгүй (Улаанбаатар), ойрынх нь эхэндээ
const upcoming = (season, limit, where = {}) => (season.status !== 'live' ? [] : Meeting.findAll({
  where: { seasonId: season.id, status: 'scheduled', startsAt: { [Op.gte]: new Date(`${today()}T00:00:00+08:00`) }, ...where },
  include: sides,
  order: [['startsAt', 'ASC'], ['id', 'ASC']],
  limit,
}));
// Сүүлд болсон, дууссан уулзалтууд. Шинэ нь эхэндээ.
async function latest(season) {
  const rows = await Meeting.findAll({
    where: { seasonId: season.id, status: 'done' }, include: sides, order: [['startsAt', 'DESC'], ['id', 'DESC']], limit: RESULTS,
  });
  return rows.map((m) => ({
    id: m.id, stage: m.stage, round: m.round, date: today(m.startsAt), home: teamView(m.home.team), away: teamView(m.away.team), ...scoreView(m, season),
  }));
}
const ofEntry = (id) => ({ [Op.or]: [{ homeId: id }, { awayId: id }] });

const serverTime = () => clock.now().toISOString();

async function publicHome() {
  const season = await currentSeason();
  if (!season) return { serverTime: serverTime(), season: null, live: [], table: [], next: [], results: [] };
  const [live, table, next, results] = await Promise.all([
    liveMeetings(season), entriesOf(season.id).then((entries) => standings(season, entries)), upcoming(season, NEXT), latest(season),
  ]);
  return { serverTime: serverTime(), season: seasonView(season), live, table, next: next.map(meetingView), results };
}

const coachView = (c) => ({ name: c.name, title: c.title, honored: c.honored, photo: c.photo });
const squadInclude = ['team', 'coaches', { association: 'members', include: [{ association: 'wrestler', include: ['title'] }] }];
const squadOrder = [['members', 'order', 'ASC'], ['coaches', 'id', 'ASC']];

async function publicTeam(teamId) {
  const season = await currentSeason();
  const entry = season && await TeamEntry.findOne({ where: { seasonId: season.id, teamId }, include: squadInclude, order: squadOrder });
  if (!entry) throw notFound('Баг олдсонгүй.');
  const [table, results, live, [next]] = await Promise.all([
    entriesOf(season.id).then((entries) => standings(season, entries)),
    Meeting.findAll({ where: { seasonId: season.id, status: 'done', ...ofEntry(entry.id) }, include: sides, order: [['startsAt', 'ASC'], ['id', 'ASC']] }),
    liveMeetings(season, ofEntry(entry.id)),
    upcoming(season, 1, ofEntry(entry.id)),
  ]);
  const { team, ...row } = table.find((r) => r.team.id === teamId);
  const { subtitle, about, companies } = entry.team;
  return {
    serverTime: serverTime(),
    season: seasonView(season),
    team: { ...team, subtitle, about, companies },
    standing: row,
    coaches: entry.coaches.map(coachView),
    members: entry.members.map((m) => ({ ...card(m.wrestler), captain: m.captain })),
    live: live[0] ?? null,
    results: results.map((m) => {
      const home = m.homeId === entry.id;
      const [score, opponentScore] = home ? [m.homeScore, m.awayScore] : [m.awayScore, m.homeScore];
      return {
        id: m.id, stage: m.stage, round: m.round, date: today(m.startsAt), opponent: teamView((home ? m.away : m.home).team), score, opponentScore, won: score > opponentScore,
      };
    }),
    next: next ? { id: next.id, stage: next.stage, round: next.round, startsAt: next.startsAt, location: next.location, opponent: teamView((next.homeId === entry.id ? next.away : next.home).team) } : null,
  };
}

// Нэг багийн бөх бүр хэдийг давсан. Орлож гарсан, орсон хоёр хоёулаа орно.
// active: одоогийн (дууссан бол сүүлийн) даваанд барилдах бөх
function wrestlersOf(bouts, side) {
  const round = altan.currentRound(bouts);
  const out = new Map();
  for (const b of bouts) {
    const w = b[side];
    if (!out.has(w.id)) out.set(w.id, { ...card(w), bouts: 0, wins: 0, active: false });
    const row = out.get(w.id);
    if (b.status === 'done') row.bouts += 1;
    if (b.winnerId === w.id) row.wins += 1;
    if (b.round === round) row.active = true;
  }
  return [...out.values()].sort((a, b) => b.wins - a.wins);
}

const withBouts = (id) => Meeting.findByPk(id, {
  include: ['season', ...sides, { association: 'bouts', include: boutSides }],
  order: [['bouts', 'round', 'ASC'], ['bouts', 'position', 'ASC']],
});

async function publicMeeting(id) {
  const m = await withBouts(id);
  if (!m || m.season.status === 'draft') throw notFound('Уулзалт олдсонгүй.');
  // Эхлээгүй уулзалтын бүрэлдэхүүнийг ажилтан өөрчилж болох тул харуулахгүй
  const bouts = ['live', 'done'].includes(m.status) ? m.bouts : [];
  const last = altan.lastResult(bouts);
  const view = meetingView(m);
  return {
    serverTime: serverTime(),
    ...view,
    ...scoreView(m, m.season, bouts),
    resultOnly: m.resultOnly,
    winningScore: altan.winningScore(m.season),
    totalBouts: altan.totalBouts(m.season),
    lineupSize: m.season.lineupSize,
    doneBouts: bouts.filter((b) => b.status === 'done').length,
    boutRound: altan.currentRound(bouts),
    boutsLive: m.status === 'live' ? bouts.filter((b) => b.status === 'live').map(boutView) : [],
    lastResult: last && boutView(last),
    homeWrestlers: wrestlersOf(bouts, 'home'),
    awayWrestlers: wrestlersOf(bouts, 'away'),
  };
}

// ---- Админ ----
const adminBout = (b) => ({ ...boutView(b), homeId: b.homeId, awayId: b.awayId, resultNo: b.resultNo, undoNo: b.undoNo });

// Хөтчийн цагийн бүсээс хамаарахгүй: өдөр, цагийг УБ-аар нь бэлэн өгнө
function adminMeetingRow(m, season, bouts = []) {
  const { date, time } = ubNow(m.startsAt);
  return {
    ...meetingView(m), ...scoreView(m, season, bouts), date, time, homeId: m.homeId, awayId: m.awayId, resultOnly: m.resultOnly, resultNo: m.resultNo, undoNo: m.undoNo, hasLineup: bouts.length > 0,
  };
}

async function adminMeetings(season) {
  const rows = await Meeting.findAll({
    where: { seasonId: season.id }, include: [...sides, { association: 'bouts', attributes: ['homeId', 'awayId', 'winnerId'] }], order: [['startsAt', 'ASC'], ['id', 'ASC']],
  });
  return rows.map((m) => adminMeetingRow(m, season, m.bouts));
}

const entryView = (e) => ({
  id: e.id,
  team: { ...teamView(e.team), shortName: e.team.shortName, subtitle: e.team.subtitle, about: e.team.about, companies: e.team.companies },
  coaches: e.coaches.map((c) => ({ id: c.id, ...coachView(c) })),
  members: e.members.map((m) => ({ ...card(m.wrestler), captain: m.captain })),
});
async function adminEntries(where) {
  return (await TeamEntry.findAll({ where, include: squadInclude, order: [['id', 'ASC'], ...squadOrder] })).map(entryView);
}

async function adminMeeting(id) {
  const m = await withBouts(id);
  if (!m) throw notFound('Уулзалт олдсонгүй.');
  const squads = await adminEntries({ id: [m.homeId, m.awayId] });
  const last = altan.lastResult(m.bouts);
  const live = m.status === 'live' && m.season.status === 'live';
  return {
    ...adminMeetingRow(m, m.season, m.bouts),
    season: seasonView(m.season),
    boutRound: altan.currentRound(m.bouts),
    substituteRound: live ? altan.nextOpenRound(m.bouts) : null,
    allDone: m.bouts.length > 0 && m.bouts.every((b) => b.status === 'done'),
    canUndo: live && Boolean(last) && !altan.startedAfter(m.bouts, last),
    lastResult: last && adminBout(last),
    bouts: m.bouts.map(adminBout),
    homeSquad: squads.find((e) => e.id === m.homeId).members,
    awaySquad: squads.find((e) => e.id === m.awayId).members,
  };
}

async function adminSeason(season) {
  const entries = await entriesOf(season.id);
  return { ...seasonView(season), table: await standings(season, entries) };
}

module.exports = {
  seasonView, teamView, adminBout, boutSides, publicHome, publicTeam, publicMeeting, adminMeetings, adminEntries, adminMeeting, adminSeason,
};
