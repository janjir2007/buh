const router = require('express').Router();
const { Entry, Tournament } = require('../../models');
const { ENTRY_STATUSES, MAX_TOURNAMENT_SIZE, TOURNAMENT_STATUSES } = require('../../config/constants');
const bracket = require('../../services/bracket');
const { addEntries, withdrawEntry } = require('../../services/requests');
const service = require('../../services/tournaments');
const { validate, findOr404, paginate, parseId, queryEnum, searchWhere } = require('../../services/validate');
const { card } = require('../../services/views');
const { adminMatch } = require('./views');

async function detail(id) {
  const t = await findOr404(Tournament, id, { include: service.withChampion }, 'Тэмцээн олдсонгүй.');
  const [view] = await service.withCounts([t]);
  const pending = await Entry.count({ where: { tournamentId: t.id, status: 'pending' } });
  return { ...view, pointRuleId: t.pointRuleId, pendingEntries: pending, ...await service.progress(t, adminMatch) };
}

router.get('/', async (req, res) => {
  const status = queryEnum(req, 'status', TOURNAMENT_STATUSES);
  res.json(await paginate(Tournament, req, {
    where: { ...searchWhere(req, ['name']), ...(status && { status }) }, include: service.withChampion, order: [['date', 'DESC'], ['id', 'DESC']],
  }, service.withCounts));
});
router.get('/:id', async (req, res) => res.json(await detail(req.params.id)));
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
for (const action of ['draw', 'start', 'finish']) {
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
