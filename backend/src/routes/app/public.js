const router = require('express').Router();
const { PointRule, Title, Tournament, Wrestler } = require('../../models');
const { TITLE_LEVELS } = require('../../config/constants');
const { totals } = require('../../services/points');
const { getRanking, rankOf } = require('../../services/ranking');
const { seasonRecord } = require('../../services/records');
const { bio, card, tournamentView } = require('../../services/views');
const { PUBLIC, withChampion, liveTournament, progress, upcoming, withCounts } = require('../../services/tournaments');
const { bouts, naadamOf, standings, titlesOf } = require('../../services/wrestlers');
const { bad, notFound } = require('../../services/errors');
const { findOr404, paginate, queryEnum, queryText, searchWhere } = require('../../services/validate');

// Бүгд нэвтрэлтгүй. Хариунд зөвхөн services/views.js-д нэрлэсэн талбар гарна.

router.get('/home', async (req, res) => {
  const [live, soon, last, ranking] = await Promise.all([
    liveTournament(),
    upcoming(),
    Tournament.findOne({ where: { status: 'finished' }, include: withChampion, order: [['date', 'DESC'], ['id', 'DESC']] }),
    getRanking(),
  ]);
  let current = null;
  if (live) {
    const { rounds, lastResultId, ...rest } = await progress(live);
    current = { ...tournamentView(live), ...rest };
  }
  res.json({
    state: live ? 'live' : 'quiet',
    live: current,
    upcoming: await withCounts(soon.slice(0, 5)),
    lastChampion: last && { tournament: { id: last.id, name: last.name, date: last.date }, wrestler: card(last.champion) },
    ranking: { year: ranking.year, currentYear: ranking.currentYear, top: ranking.items.slice(0, 3).map(({ history, ...r }) => r) },
  });
});

router.get('/tournaments', async (req, res) => {
  const status = queryEnum(req, 'status', ['registration', 'closed', 'live', 'finished', 'cancelled']);
  res.json(await paginate(Tournament, req, {
    where: { status: status ?? PUBLIC }, include: withChampion, order: [['date', 'DESC'], ['id', 'DESC']],
  }, withCounts));
});

router.get('/tournaments/:id', async (req, res) => {
  const t = await findOr404(Tournament, req.params.id, { include: withChampion });
  if (t.status === 'draft') throw notFound();
  const [view] = await withCounts([t]);
  // Эхлэхээс өмнөх оноолт урьдчилсан (админ сольж магадгүй) тул нийтлэхгүй
  const { lastResultId, ...rest } = await progress(t);
  res.json({ ...view, ...(t.currentRound ? rest : { wrestlers: 0, remaining: 0, totalRounds: 0, live: [], next: [], lastResults: [], rounds: [] }) });
});

router.get('/wrestlers', async (req, res) => {
  const level = queryEnum(req, 'level', TITLE_LEVELS);
  res.json(await paginate(Wrestler, req, {
    where: searchWhere(req, ['name', 'aimag']),
    include: [{ association: 'title', ...(level && { where: { level } }) }],
    // Өндөр цолтой нь эхэнд, цолгүй нь сүүлд
    order: [[{ model: Title, as: 'title' }, 'order', 'DESC NULLS LAST'], ['name', 'ASC'], ['id', 'ASC']],
  }, (rows) => rows.map(card)));
});

router.get('/wrestlers/:id', async (req, res) => {
  const w = await findOr404(Wrestler, req.params.id, { include: ['title'] }, 'Бөх олдсонгүй.');
  const [season, rank, naadam, titles, recent, live] = await Promise.all([
    seasonRecord(w.id), rankOf(w.id), naadamOf(w.id), titlesOf(w.id), bouts(w.id), standings([w.id]),
  ]);
  const now = live.get(w.id) ?? null;
  const today = now ? await bouts(w.id, { tournamentId: now.tournamentId, limit: 20 }) : [];
  res.json({
    ...bio(w),
    season,
    rank,
    naadam: naadam.map((n) => ({ ...n, title: titles.find((t) => t.year === n.year && t.title.level === 'uls')?.title ?? null })),
    titles,
    recent,
    lastDate: recent[0]?.tournament.date ?? null,
    now,
    beatenToday: today.filter((b) => b.won),
  });
});

router.get('/ranking', async (req, res) => {
  const level = queryEnum(req, 'level', ['uls', 'aimag']);
  const text = queryText(req, 'year');
  if (text !== undefined && !/^(19|20)\d{2}$/.test(text)) throw bad('Он буруу байна.');
  res.json(await getRanking({ level, year: text && Number(text) }));
});

router.get('/point-rules', async (req, res) => {
  const rules = await PointRule.findAll({ order: [['id', 'ASC']] });
  res.json(rules.map((r) => ({
    id: r.id, name: r.name, participationBonus: r.participationBonus, firstPaidRound: r.firstPaidRound, totalByRoundsWon: totals(r),
  })));
});

module.exports = router;
