const router = require('express').Router();
const { ENTRY_STATUSES, REQUEST_STATUSES } = require('../../config/constants');
const { TYPES, decide, phoneVerified } = require('../../services/requests');
const { sendPrivate } = require('../../services/files');
const { notFound } = require('../../services/errors');
const { validate, findOr404, paginate, parseId, queryEnum, queryId } = require('../../services/validate');
const { card, titleView } = require('../../services/views');

const wrestler = { association: 'wrestler', include: ['title'] };
const INCLUDE = {
  entries: [wrestler, 'tournament'], roles: [wrestler, 'user'], titles: [wrestler, 'title'], profiles: [wrestler],
};
// Зургийн файлын нэр гарахгүй: зургийг /:type/:id/photo-оос авна
const EXTRA = {
  entries: (r) => ({ tournament: { id: r.tournament.id, name: r.tournament.name, date: r.tournament.date, size: r.tournament.size } }),
  roles: (r) => ({ name: r.name, aimag: r.aimag, titleLevel: r.titleLevel, user: { name: r.user.name, phone: r.user.phone }, hasPhoto: true }),
  titles: (r) => ({ title: titleView(r.title), year: r.year, naadam: r.naadam, hasPhoto: true }),
  // verified: шинэ дугаарыг кодоор баталсан эсэх. false бол зөвшөөрөх боломжгүй.
  profiles: (r) => ({ field: r.field, oldValue: r.oldValue, newValue: r.newValue, ...(r.field === 'phone' && { verified: phoneVerified(r, r.wrestler) }) }),
};
const view = (type) => (r) => ({
  id: r.id, status: r.status, reason: r.reason, createdAt: r.createdAt, decidedAt: r.decidedAt, wrestler: card(r.wrestler), ...EXTRA[type](r),
});

router.param('type', (req, res, next, type) => next(Object.hasOwn(TYPES, type) ? undefined : notFound()));

router.get('/counts', async (req, res) => {
  const counts = await Promise.all(Object.entries(TYPES).map(async ([k, { Model }]) => [k, await Model.count({ where: { status: 'pending' } })]));
  res.json({ ...Object.fromEntries(counts), total: counts.reduce((n, [, c]) => n + c, 0) });
});

router.get('/:type', async (req, res) => {
  const { type } = req.params;
  const status = queryEnum(req, 'status', type === 'entries' ? ENTRY_STATUSES : REQUEST_STATUSES) ?? 'pending';
  const tournamentId = type === 'entries' ? queryId(req, 'tournamentId') : undefined;
  res.json(await paginate(TYPES[type].Model, req, {
    where: { status, ...(tournamentId && { tournamentId }) }, include: INCLUDE[type], order: [['id', status === 'pending' ? 'ASC' : 'DESC']],
  }, (rows) => rows.map(view(type))));
});

// Үнэмлэх, гэрчилгээ: зөвхөн нэвтэрсэн админд (requireAdmin нь routes/admin/index.js-д)
router.get('/:type/:id/photo', async (req, res) => {
  const row = await findOr404(TYPES[req.params.type].Model, req.params.id);
  if (!row.photo) throw notFound('Зураг алга.');
  await sendPrivate(res, row.photo);
});

const respond = async (req, res, decision) => {
  const { type } = req.params;
  const id = parseId(req.params.id);
  await decide(type, id, { ...decision, admin: req.admin });
  res.json(view(type)(await TYPES[type].Model.findByPk(id, { include: INCLUDE[type] })));
};
router.post('/:type/:id/approve', (req, res) => respond(req, res, {
  approve: true,
  // Зөвхөн бөхийн эрхэд: бүртгэлтэй бөхтэй холбох эсвэл шинээр үүсгэх
  options: validate(req.body ?? {}, {
    wrestlerId: { label: 'Бөх', type: 'int', nullable: true },
    create: { label: 'Шинэ бөх', type: 'bool' },
    titleId: { label: 'Цол', type: 'int', nullable: true },
  }),
}));
router.post('/:type/:id/reject', (req, res) => respond(req, res, {
  approve: false, ...validate(req.body ?? {}, { reason: { label: 'Шалтгаан', required: true, max: 500 } }),
}));

module.exports = router;
