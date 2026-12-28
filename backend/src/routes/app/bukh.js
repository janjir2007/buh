const router = require('express').Router();
const { Op, col } = require('sequelize');
const { Entry, Match, ProfileChange, Title, TitleRequest, Tournament, WrestlerTitle } = require('../../models');
const bracket = require('../../services/bracket');
const { clock, isToday, today } = require('../../services/dates');
const { notFound } = require('../../services/errors');
const { withPrivate } = require('../../services/files');
const { pointHistory, rankOf } = require('../../services/ranking');
const { seasonRecord } = require('../../services/records');
const { currentYear } = require('../../services/seasons');
const {
  NOTICE, assertPhoneChange, cancelEntry, cancellable, latestRequests, submitEntry, submitProfileChanges, submitTitle,
} = require('../../services/requests');
const { sides, matchesOf, upcoming, withCounts } = require('../../services/tournaments');
const { validate, parseId } = require('../../services/validate');
const { bio, card, matchView, titleView, tournamentView } = require('../../services/views');
const { beatenIn, bouts, nextTitle, titlesOf } = require('../../services/wrestlers');
const { confirmPassword, currentRule } = require('../../services/auth');
const { sendCode } = require('../../services/sms');
const limits = require('../../middleware/limits');
const upload = require('../../middleware/upload');

// Зөвхөн req.wrestler буюу нэвтэрсэн бөхийн өөрийнх нь мэдээлэл. Бөхийн id-г хүсэлтээс хэзээ ч уншихгүй.

// canCancel: оноолт хүртэл өөрөө болино, дараа нь холбоонд хандана
const entryView = (e, early) => (e ? {
  status: e.status, reason: e.reason, createdAt: e.createdAt, canCancel: ['pending', 'approved'].includes(e.status) && early.has(e.tournamentId),
} : null);

// Удахгүй болох тэмцээнүүд + миний хүсэлт (сүүлийнх нь)
async function upcomingFor(wrestlerId) {
  const list = await withCounts(await upcoming());
  const [entries, early] = await Promise.all([
    Entry.findAll({ where: { wrestlerId, tournamentId: list.map((t) => t.id) }, order: [['id', 'ASC']] }), cancellable(list),
  ]);
  return list.map((t) => ({ ...t, entry: entryView(entries.filter((e) => e.tournamentId === t.id).at(-1), early) }));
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

// Миний тэмцээн: тэмцээн бүрээс сүүлийн хүсэлт. Болох гэж буй нь эхэнд (ойр нь дээрээ), дараа нь миний орсон, дууссан нь.
router.get('/entries', async (req, res) => {
  const rows = await Entry.findAll({ where: { wrestlerId: req.wrestler.id }, include: ['tournament'], order: [['id', 'DESC']] });
  const last = rows.filter((e, i) => rows.findIndex((x) => x.tournamentId === e.tournamentId) === i);
  const active = last.filter(({ tournament: t }) => ['registration', 'closed', 'live'].includes(t.status) || (t.status === 'cancelled' && t.date >= today()));
  const past = last.filter((e) => e.tournament.status === 'finished' && e.status === 'approved');
  active.sort((a, b) => a.tournament.date.localeCompare(b.tournament.date));
  past.sort((a, b) => b.tournament.date.localeCompare(a.tournament.date));
  const early = await cancellable(active.map((e) => e.tournament));
  res.json([...active, ...past.slice(0, 10)].map((e) => ({ ...entryView(e, early), tournament: tournamentView(e.tournament) })));
});

router.post('/tournaments/:id/entry', async (req, res) => {
  const entry = await submitEntry(req.wrestler.id, parseId(req.params.id));
  res.status(201).json(entryView(entry, await cancellable([await Tournament.findByPk(entry.tournamentId)])));
});
router.delete('/tournaments/:id/entry', async (req, res) => {
  const { status } = validate(req.body ?? {}, { status: { label: 'Төлөв', enum: ['pending', 'approved'] } });
  await cancelEntry(req.wrestler.id, parseId(req.params.id), status);
  res.json({ message: 'Хүсэлтээ цуцаллаа.' });
});

const ready = (value) => async (req, res) => {
  const { matchId } = validate(req.body ?? {}, { matchId: { label: 'Барилдаан', type: 'int', required: true, min: 1 } });
  const m = await bracket.setReady(req.wrestler.id, matchId, value);
  res.json({ matchId: m.id, readyAt: m.redId === req.wrestler.id ? m.redReadyAt : m.blueReadyAt });
};
router.post('/ready', ready(true));
router.delete('/ready', ready(false));

const titleRequests = (wrestlerId) => TitleRequest.findAll({ where: { wrestlerId }, include: ['title'], order: [['id', 'DESC']] });

router.get('/record', async (req, res) => {
  const { id } = req.wrestler;
  const rank = await rankOf(id);
  const [season, points, titles, matches, requests] = await Promise.all([
    seasonRecord(id), pointHistory(id, rank.year), titlesOf(id), bouts(id, { limit: 50 }), titleRequests(id),
  ]);
  res.json({
    currentYear: currentYear(), rank, season, points, titles, bouts: matches, requests: latestRequests(requests, 'titleId').map(titleRequestView),
  });
});

// state: owned = түүхэнд нь бий, pending = хүсэлт нь хянагдаж байна, null = мэдүүлж болно
router.get('/titles', async (req, res) => {
  const [all, own, asked] = await Promise.all([
    Title.findAll({ order: [['order', 'ASC']] }), WrestlerTitle.findAll({ where: { wrestlerId: req.wrestler.id } }), titleRequests(req.wrestler.id),
  ]);
  res.json(all.map((t) => ({
    ...titleView(t),
    state: own.some((x) => x.titleId === t.id) ? 'owned' : asked.some((x) => x.titleId === t.id && x.status === 'pending') ? 'pending' : null,
  })));
});

const titleRequestView = (r) => ({
  id: r.id, title: titleView(r.title), year: r.year, naadam: r.naadam, status: r.status, reason: r.reason, createdAt: r.createdAt,
});
router.get('/title-requests', async (req, res) => {
  res.json((await titleRequests(req.wrestler.id)).map(titleRequestView));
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
  const last = latestRequests(await ProfileChange.findAll({ where: { wrestlerId: req.wrestler.id }, order: [['id', 'DESC']] }), 'field').reverse();
  const only = (status) => last.filter((c) => c.status === status).map(changeView);
  // Саяхан солигдсон бол апп "шинэ дугаараараа нэвтэрнэ" гэж сануулна
  const moved = await ProfileChange.findOne({
    where: { wrestlerId: req.wrestler.id, field: 'phone', status: 'approved', newValue: req.user.phone ?? '', decidedAt: { [Op.gt]: new Date(clock.now() - NOTICE) } },
    order: [['id', 'DESC']],
  });
  // Өөрийнх нь утас: зөвхөн өөрт нь
  res.json({
    ...bio(req.wrestler), phone: req.user.phone, hasPassword: Boolean(req.user.passwordHash), phoneChangedAt: moved?.decidedAt ?? null, pending: only('pending'), rejected: only('rejected'),
  });
});
router.get('/profile-changes', async (req, res) => {
  const rows = await ProfileChange.findAll({ where: { wrestlerId: req.wrestler.id }, order: [['id', 'DESC']], limit: 50 });
  res.json(rows.map(changeView));
});
// Утас солих: код ШИНЭ дугаар руу очно. Дараа нь profile-changes-д code, password-той илгээнэ.
router.post('/phone-code', limits.password(), ...limits.sendCode(), async (req, res) => {
  const { phone } = validate(req.body, { phone: { label: 'Утас', type: 'phone', required: true } });
  if (req.user.passwordHash) await confirmPassword(req.user, validate(req.body, { password: currentRule }).password);
  await assertPhoneChange(req.wrestler, req.user, phone);
  await sendCode(phone, 'phone');
  res.json({ message: 'Код илгээлээ. Мессежээ шалгана уу.' });
});
router.post('/profile-changes', ...limits.phoneChange(), async (req, res) => {
  // { field, value } эсвэл хамт шийдэх хэд: { changes: [{ field, value }] }
  const many = req.body?.changes !== undefined;
  const rows = await submitProfileChanges(req.wrestler.id, req.user, req.body);
  res.status(201).json(many ? rows.map(changeView) : changeView(rows[0]));
});
router.delete('/profile-changes/:id', async (req, res) => {
  const n = await ProfileChange.destroy({ where: { id: parseId(req.params.id), wrestlerId: req.wrestler.id, status: 'pending' } });
  if (!n) throw notFound('Хүсэлт олдсонгүй.');
  res.json({ message: 'Хүсэлтээ цуцаллаа.' });
});

module.exports = router;
