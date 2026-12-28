const router = require('express').Router();
const { Op, col } = require('sequelize');
const { Entry, Match, ProfileChange, Title, TitleRequest, Tournament } = require('../../models');
const bracket = require('../../services/bracket');
const { clock, isToday } = require('../../services/dates');
const { notFound } = require('../../services/errors');
const { withPrivate } = require('../../services/files');
const { pointHistory, rankOf } = require('../../services/ranking');
const { seasonRecord } = require('../../services/records');
const { currentYear } = require('../../services/seasons');
const { cancelEntry, submitEntry, submitProfileChange, submitTitle } = require('../../services/requests');
const { sides, matchesOf, upcoming, withCounts } = require('../../services/tournaments');
const { validate, parseId } = require('../../services/validate');
const { bio, card, matchView, titleView, tournamentView } = require('../../services/views');
const { beatenIn, bouts, nextTitle, titlesOf } = require('../../services/wrestlers');
const upload = require('../../middleware/upload');

// Зөвхөн req.wrestler буюу нэвтэрсэн бөхийн өөрийнх нь мэдээлэл. Бөхийн id-г хүсэлтээс хэзээ ч уншихгүй.

const entryView = (e) => (e ? { status: e.status, reason: e.reason, createdAt: e.createdAt } : null);

// Удахгүй болох тэмцээнүүд + миний хүсэлт (сүүлийнх нь)
async function upcomingFor(wrestlerId) {
  const list = await withCounts(await upcoming());
  const entries = await Entry.findAll({ where: { wrestlerId, tournamentId: list.map((t) => t.id) }, order: [['id', 'ASC']] });
  return list.map((t) => ({ ...t, entry: entryView(entries.filter((e) => e.tournamentId === t.id).at(-1)) }));
}

// Бөхийн нүүрт харуулах барилдаан: тэмцээн бүрийн сүүлийнхээс нь.
// - Үлдсэн бөх (барилдах, эсвэл давсан) тэмцээн үргэлжилж байхад шөнөжин хэвээр.
// - Хасагдсан, түрүүлсэн нь сүүлийн барилдааныхаа өдрийн эцэс хүртэл (УБ), ажилтан тэмцээнийг дуусгаагүй ч.
// - Олон бол: барилдах нь, дараа нь давсан нь, дараа нь өнөөдөр хасагдсан, түрүүлсэн нь.
// Батлаагүй давааны оноолтыг харуулахгүй: тэр хүртэл "Та яллаа" хэвээр.
async function lastMatch(id) {
  const dayAgo = new Date(clock.now().getTime() - 24 * 3600 * 1000);
  const rows = await Match.findAll({
    where: { [Op.or]: [{ redId: id }, { blueId: id }], round: { [Op.lte]: col('tournament.confirmed_round') } },
    include: [...sides, {
      association: 'tournament', where: { [Op.or]: [{ status: 'live' }, { status: 'finished', finishedAt: { [Op.gt]: dayAgo } }] },
    }],
    order: [[{ model: Tournament, as: 'tournament' }, 'startedAt', 'DESC'], ['round', 'DESC']],
  });
  // Тэмцээн бүрээс зөвхөн сүүлийн даваа: түүнээс өмнөх нь үргэлж дууссан
  const last = rows.filter((m, i) => rows.findIndex((x) => x.tournamentId === m.tournamentId) === i);
  const live = last.filter((m) => m.tournament.status === 'live');
  const fighting = live.find((m) => m.status !== 'done');
  if (fighting) return { last: fighting, champion: false };

  const ended = [];
  for (const m of [...live, ...last.filter((x) => x.tournament.status !== 'live')]) {
    const won = m.winnerId === id;
    const champion = won && m.round === m.tournament.currentRound
      && await Match.count({ where: { tournamentId: m.tournamentId, round: m.round } }) === 1;
    if (won && !champion && m.tournament.status === 'live') return { last: m, champion };
    if (isToday(m.finishedAt)) ended.push({ last: m, champion });
  }
  return ended[0] ?? null;
}

async function matchDay(id) {
  const found = await lastMatch(id);
  if (!found) return null;
  const { last, champion } = found;
  const { tournament } = last;
  const base = { tournament: tournamentView(tournament), ...await beatenIn(id, tournament.id) };
  if (last.status !== 'done') {
    const round = await matchesOf(tournament.id, { round: last.round });
    const mine = last.redId === id;
    const opponent = mine ? last.blue : last.red;
    return {
      state: 'match_day',
      ...base,
      round: last.round,
      match: { id: last.id, status: last.status, startedAt: last.startedAt, opponent: { ...card(opponent), cutout: opponent.cutout } },
      readyAt: mine ? last.redReadyAt : last.blueReadyAt,
      now: round.filter((m) => m.status === 'live' && m.id !== last.id).map(matchView),
      // Надаас өмнө эхлээгүй байгаа барилдаан. 0 бол "Дараагийнх нь та".
      ahead: round.filter((m) => m.status === 'pending' && m.position < last.position).length,
    };
  }
  if (last.winnerId !== id) {
    return { state: 'out', ...base, round: last.round, lostTo: card(last.redId === id ? last.blue : last.red) };
  }
  return {
    state: 'won',
    ...base,
    champion,
    round: last.round,
    nextRound: champion ? null : last.round + 1,
    beaten: last.bye ? null : card(last.redId === id ? last.blue : last.red),
  };
}

router.get('/home', async (req, res) => {
  const w = req.wrestler;
  const day = await matchDay(w.id);
  if (day) return res.json({ wrestler: bio(w), ...day });
  const [rank, season, tournaments, next, recent] = await Promise.all([
    rankOf(w.id), seasonRecord(w.id), upcomingFor(w.id), nextTitle(w), bouts(w.id, { limit: 3 }),
  ]);
  return res.json({ wrestler: bio(w), state: 'normal', currentYear: currentYear(), rank, season, nextTournament: tournaments[0] ?? null, nextTitle: next, recent });
});

router.get('/tournaments', async (req, res) => res.json(await upcomingFor(req.wrestler.id)));

// Миний оролцсон, хүсэлт илгээсэн бүх тэмцээн
router.get('/entries', async (req, res) => {
  const rows = await Entry.findAll({ where: { wrestlerId: req.wrestler.id }, include: ['tournament'], order: [['id', 'DESC']], limit: 50 });
  res.json(rows.map((e) => ({ ...entryView(e), tournament: tournamentView(e.tournament) })));
});

router.post('/tournaments/:id/entry', async (req, res) => {
  res.status(201).json(entryView(await submitEntry(req.wrestler.id, parseId(req.params.id))));
});
router.delete('/tournaments/:id/entry', async (req, res) => {
  await cancelEntry(req.wrestler.id, parseId(req.params.id));
  res.json({ message: 'Хүсэлтээ цуцаллаа.' });
});

const ready = (value) => async (req, res) => {
  const { matchId } = validate(req.body ?? {}, { matchId: { label: 'Барилдаан', type: 'int', required: true, min: 1 } });
  const m = await bracket.setReady(req.wrestler.id, matchId, value);
  res.json({ matchId: m.id, readyAt: m.redId === req.wrestler.id ? m.redReadyAt : m.blueReadyAt });
};
router.post('/ready', ready(true));
router.delete('/ready', ready(false));

router.get('/record', async (req, res) => {
  const { id } = req.wrestler;
  const rank = await rankOf(id);
  const [season, points, titles, matches] = await Promise.all([seasonRecord(id), pointHistory(id, rank.year), titlesOf(id), bouts(id, { limit: 50 })]);
  res.json({ rank, season, points, titles, bouts: matches });
});

router.get('/titles', async (req, res) => res.json((await Title.findAll({ order: [['order', 'ASC']] })).map(titleView)));

const titleRequestView = (r) => ({
  id: r.id, title: titleView(r.title), year: r.year, naadam: r.naadam, status: r.status, reason: r.reason, createdAt: r.createdAt,
});
router.get('/title-requests', async (req, res) => {
  const rows = await TitleRequest.findAll({ where: { wrestlerId: req.wrestler.id }, include: ['title'], order: [['id', 'DESC']] });
  res.json(rows.map(titleRequestView));
});
router.post('/title-requests', upload, async (req, res) => {
  const data = validate(req.body, {
    titleId: { label: 'Цол', type: 'int', required: true },
    year: { label: 'Авсан он', type: 'int', required: true, min: 1950 },
    naadam: { label: 'Аль наадам', required: true, max: 200 },
  });
  const row = await submitTitle(req.wrestler.id, data, (create) => withPrivate(req.file, create));
  res.status(201).json(titleRequestView(await row.reload({ include: ['title'] })));
});

const changeView = ({ id, field, oldValue, newValue, status, reason, createdAt }) => ({ id, field, oldValue, newValue, status, reason, createdAt });
router.get('/profile', async (req, res) => {
  const pending = await ProfileChange.findAll({ where: { wrestlerId: req.wrestler.id, status: 'pending' }, order: [['id', 'ASC']] });
  // Өөрийнх нь утас: зөвхөн өөрт нь
  res.json({ ...bio(req.wrestler), phone: req.user.phone, pending: pending.map(changeView) });
});
router.get('/profile-changes', async (req, res) => {
  const rows = await ProfileChange.findAll({ where: { wrestlerId: req.wrestler.id }, order: [['id', 'DESC']], limit: 50 });
  res.json(rows.map(changeView));
});
router.post('/profile-changes', async (req, res) => {
  res.status(201).json(changeView(await submitProfileChange(req.wrestler, req.user, req.body)));
});
router.delete('/profile-changes/:id', async (req, res) => {
  const n = await ProfileChange.destroy({ where: { id: parseId(req.params.id), wrestlerId: req.wrestler.id, status: 'pending' } });
  if (!n) throw notFound('Хүсэлт олдсонгүй.');
  res.json({ message: 'Хүсэлтээ цуцаллаа.' });
});

module.exports = router;
