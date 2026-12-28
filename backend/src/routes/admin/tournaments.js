const router = require('express').Router();
const { Entry, Tournament } = require('../../models');
const { ENTRY_STATUSES, MAX_TOURNAMENT_SIZE, TOURNAMENT_STATUSES } = require('../../config/constants');
const bracket = require('../../services/bracket');
const { addEntries, withdrawEntry } = require('../../services/requests');
const service = require('../../services/tournaments');
const { validate, findOr404, paginate, parseId, queryEnum, searchWhere } = require('../../services/validate');
const { card } = require('../../services/views');
const { adminMatch } = require('./views');

async function detail(id, onlyCurrent = false) {
  const t = await findOr404(Tournament, id, { include: service.withChampion }, 'Тэмцээн олдсонгүй.');
  const [view] = await service.withCounts([t]);
  const pending = await Entry.count({ where: { tournamentId: t.id, status: 'pending' } });
  return { ...view, pointRuleId: t.pointRuleId, pendingEntries: pending, ...await service.progress(t, { view: adminMatch, admin: true, onlyCurrent }) };
}

router.get('/', async (req, res) => {
  const status = queryEnum(req, 'status', TOURNAMENT_STATUSES);
  res.json(await paginate(Tournament, req, {
    where: { ...searchWhere(req, ['name']), ...(status && { status }) }, include: service.withChampion, order: [['date', 'DESC'], ['id', 'DESC']],
  }, service.withCounts));
});
// ?round=current: зөвхөн одоогийн даваа (дүн оруулах хуудас 5 секунд тутам ачаална)
router.get('/:id', async (req, res) => res.json(await detail(req.params.id, queryEnum(req, 'round', ['current']) === 'current')));
router.post('/', async (req, res) => res.status(201).json(await detail((await service.create(req.body, req.admin)).id)));
router.put('/:id', async (req, res) => {
  await service.update(parseId(req.params.id), req.body, req.admin);
  res.json(await detail(req.params.id));
});
router.delete('/:id', async (req, res) => {
  await service.remove(parseId(req.params.id), req.admin);
  res.json({ message: 'Ноорог устлаа.' });
});

// publish, close, reopen, cancel
for (const action of Object.keys(service.ACTIONS)) {
  router.post(`/:id/${action}`, async (req, res) => {
    await service.transition(parseId(req.params.id), action, req.admin);
    res.json(await detail(req.params.id));
  });
}
// Оноолтыг батлах хоёр үйлдэл: ажилтны харсан оноолтын drawKey заавал
const seenKey = { drawKey: { label: 'Оноолт', required: true, max: 64 } };
router.post('/:id/start', async (req, res) => {
  await bracket.start(parseId(req.params.id), { ...validate(req.body, seenKey), admin: req.admin });
  res.json(await detail(req.params.id, true));
});
router.post('/:id/confirm-round', async (req, res) => {
  const data = validate(req.body, { ...seenKey, round: { label: 'Даваа', type: 'int', required: true } });
  await bracket.confirmRound(parseId(req.params.id), { ...data, admin: req.admin });
  res.json(await detail(req.params.id, true));
});
router.post('/:id/unconfirm-round', async (req, res) => {
  await bracket.unconfirmRound(parseId(req.params.id), { admin: req.admin });
  res.json(await detail(req.params.id, true));
});
for (const action of ['draw', 'finish']) {
  router.post(`/:id/${action}`, async (req, res) => {
    await bracket[action](parseId(req.params.id), { admin: req.admin });
    res.json(await detail(req.params.id));
  });
}
router.post('/:id/swap', async (req, res) => {
  const { a, b } = validate(req.body, { a: { label: 'Эхний бөх', type: 'int', required: true }, b: { label: 'Хоёр дахь бөх', type: 'int', required: true } });
  await bracket.swap(parseId(req.params.id), a, b, { admin: req.admin });
  res.json(await detail(req.params.id));
});

router.get('/:id/entries', async (req, res) => {
  const t = await findOr404(Tournament, req.params.id);
  const status = queryEnum(req, 'status', ENTRY_STATUSES);
  res.json(await paginate(Entry, req, {
    where: { tournamentId: t.id, ...(status && { status }) }, include: [{ association: 'wrestler', include: ['title'] }], order: [['id', 'ASC']],
  }, (rows) => rows.map((e) => ({ id: e.id, status: e.status, reason: e.reason, createdAt: e.createdAt, wrestler: card(e.wrestler) }))));
});

// Ажилтан шууд нэмэх (аппгүй бөх ч болно), хасах. Оноолт хүртэл.
router.post('/:id/entries', async (req, res) => {
  const { wrestlerIds } = validate(req.body, { wrestlerIds: { label: 'Бөхчүүд', type: 'ids', required: true, max: MAX_TOURNAMENT_SIZE } });
  await addEntries(parseId(req.params.id), wrestlerIds, req.admin);
  res.status(201).json(await detail(req.params.id));
});
router.delete('/:id/entries/:wrestlerId', async (req, res) => {
  const { reason } = validate(req.body, { reason: { label: 'Шалтгаан', required: true, max: 500 } });
  await withdrawEntry(parseId(req.params.id), parseId(req.params.wrestlerId), reason, req.admin);
  res.json(await detail(req.params.id));
});

module.exports = router;
