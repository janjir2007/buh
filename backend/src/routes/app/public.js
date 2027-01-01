const router = require('express').Router();
const { PointRule, Title, Tournament, Wrestler } = require('../../models');
const { TITLE_LEVELS } = require('../../config/constants');
const { totals } = require('../../services/points');
const { getRanking, pointHistory, rankOf, rankingYear } = require('../../services/ranking');
const { seasonRecord } = require('../../services/records');
const { bio, card, tournamentView } = require('../../services/views');
const { PUBLIC, withChampion, homeTournament, publicProgress, upcoming, withCounts } = require('../../services/tournaments');
const { beatenIn, bouts, naadamOf, standings, titlesOf } = require('../../services/wrestlers');
const { clock } = require('../../services/dates');
const { bad, notFound } = require('../../services/errors');
const { findOr404, pageResult, paginate, paging, queryEnum, queryId, queryText, searchWhere } = require('../../services/validate');

// Бүгд нэвтрэлтгүй. Хариунд зөвхөн services/views.js-д нэрлэсэн талбар гарна.

// Утасны цаг буруу байж болно: барилдааны цагийг апп үүнээс тоолно
const serverTime = () => clock.now().toISOString();

router.get('/home', async (req, res) => {
  const [live, soon, last, ranking] = await Promise.all([
    homeTournament(),
    upcoming(),
    Tournament.findOne({ where: { status: 'finished' }, include: withChampion, order: [['date', 'DESC'], ['id', 'DESC']] }),
    getRanking({ limit: 3 }),
  ]);
  res.json({
    serverTime: serverTime(),
    state: live ? 'live' : 'quiet',
    // Зөвхөн тойм: апп 5 секунд тутам ачаална. Давааны бүх хос tournaments/:id-д.
    live: live && { ...tournamentView(live), ...await publicProgress(live) },
    upcoming: await withCounts(soon.slice(0, 5)),
    lastChampion: last && { tournament: { id: last.id, name: last.name, date: last.date }, wrestler: card(last.champion) },
    ranking: { year: ranking.year, currentYear: ranking.currentYear, top: ranking.items },
  });
});

router.get('/tournaments', async (req, res) => {
  const status = queryEnum(req, 'status', ['registration', 'closed', 'live', 'finished', 'cancelled']);
  res.json(await paginate(Tournament, req, {
    where: { status: status ?? PUBLIC }, include: withChampion, order: [['date', 'DESC'], ['id', 'DESC']],
  }, withCounts));
});

// Тойм + нэг даваа. ?round=N, өгөхгүй бол одоогийн батлагдсан даваа. Батлаагүй даваа 404.
router.get('/tournaments/:id', async (req, res) => {
  const round = queryId(req, 'round');
  if (round === 0) throw bad('Даваа буруу байна.');
  const t = await findOr404(Tournament, req.params.id, { include: withChampion });
  if (t.status === 'draft') throw notFound();
  const [view] = await withCounts([t]);
  res.json({ serverTime: serverTime(), ...view, ...await publicProgress(t, round ?? 'current') });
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
  res.json({
    ...bio(w),
    season,
    rank,
    naadam: naadam.map((n) => ({ ...n, title: titles.find((t) => t.year === n.year && t.title.level === 'uls')?.title ?? null })),
    titles,
    recent,
    lastDate: recent[0]?.date ?? null,
    now,
    ...(now ? await beatenIn(w.id, now.tournamentId) : { beatenToday: [], onlyToday: true }),
  });
});

function queryYear(req) {
  const text = queryText(req, 'year');
  if (text !== undefined && !/^(19|20)\d{2}$/.test(text)) throw bad('Он буруу байна.');
  return text && Number(text);
}

// Дараагийн хуудсыг эхний хуудасны year-тэй нь асууна: жил солигдоход жагсаалт дундаасаа өөрчлөгдөхгүй
router.get('/ranking', async (req, res) => {
  const level = queryEnum(req, 'level', ['uls', 'aimag']);
  const p = paging(req);
  const { year, currentYear, items, total } = await getRanking({ level, year: queryYear(req), limit: p.limit, offset: p.offset });
  res.json({ year, currentYear, ...pageResult(items, total, p) });
});

// Чансааны нэг мөрийг нээхэд
router.get('/wrestlers/:id/points', async (req, res) => {
  const w = await findOr404(Wrestler, req.params.id, {}, 'Бөх олдсонгүй.');
  const year = queryYear(req) ?? await rankingYear();
  res.json({ year, items: await pointHistory(w.id, year) });
});

// Энэ хуулбарт Алтан цомын улирал байхгүй: таб хоосон улирал харуулна
router.get('/altan', (req, res) => {
  res.json({ season: null, live: [], table: [], next: [], results: [] });
});

router.get('/point-rules', async (req, res) => {
  const rules = await PointRule.findAll({ order: [['id', 'ASC']] });
  res.json(rules.map((r) => ({
    id: r.id, name: r.name, participationBonus: r.participationBonus, firstPaidRound: r.firstPaidRound, totalByRoundsWon: totals(r),
  })));
});

module.exports = router;
