const router = require('express').Router();
const { Title, Wrestler } = require('../../models');
const { TITLE_LEVELS } = require('../../config/constants');
const audit = require('../../services/audit');
const { bad, conflict } = require('../../services/errors');
const { removePublic, savePublic } = require('../../services/files');
const tx = require('../../services/tx');
const { validate, findOr404, paginate, queryEnum, searchWhere } = require('../../services/validate');
const { bio } = require('../../services/views');
const { requireOwner } = require('../../middleware/auth');
const upload = require('../../middleware/upload');

const schema = {
  name: { label: 'Нэр', required: true, max: 100 },
  titleId: { label: 'Цол', type: 'int', nullable: true },
  aimag: { label: 'Аймаг', required: true, max: 100 },
  sum: { label: 'Сум', max: 100 },
  club: { label: 'Дэвжээ', max: 100 },
  sportsCommittee: { label: 'Спорт хороо', max: 100 },
  birthDate: { label: 'Төрсөн огноо', type: 'date', nullable: true },
  height: { label: 'Өндөр', type: 'int', nullable: true, min: 120, max: 230 },
  weight: { label: 'Жин', type: 'int', nullable: true, min: 40, max: 300 },
};
const view = (w) => ({ ...bio(w), birthDate: w.birthDate, linked: Boolean(w.userId) });
const find = (id) => findOr404(Wrestler, id, { include: ['title'] }, 'Бөх олдсонгүй.');

async function read(body, options) {
  const data = validate(body, schema, options);
  if (data.titleId && !await Title.findByPk(data.titleId)) throw bad('Цол буруу байна.');
  return data;
}

router.get('/', async (req, res) => {
  const level = queryEnum(req, 'level', TITLE_LEVELS);
  res.json(await paginate(Wrestler, req, {
    where: searchWhere(req, ['name', 'aimag']), include: [{ association: 'title', ...(level && { where: { level } }) }], order: [['name', 'ASC'], ['id', 'ASC']],
  }, (rows) => rows.map(view)));
});
router.get('/:id', async (req, res) => res.json(view(await find(req.params.id))));

router.post('/', async (req, res) => {
  const data = await read(req.body);
  const w = await tx(null, async (transaction) => {
    const row = await Wrestler.create(data, { transaction });
    await audit(req.admin, 'create', 'wrestler', row.id, { name: row.name }, transaction);
    return row;
  });
  res.status(201).json(view(await find(w.id)));
});

router.put('/:id', async (req, res) => {
  const w = await find(req.params.id);
  const data = await read(req.body, { partial: true });
  await tx(null, async (transaction) => {
    await w.update(data, { transaction });
    await audit(req.admin, 'update', 'wrestler', w.id, { fields: Object.keys(data) }, transaction);
  });
  res.json(view(await find(w.id)));
});

// Барилдсан, оноотой бөхийг DB өөрөө устгуулахгүй (409)
router.delete('/:id', async (req, res) => {
  const w = await find(req.params.id);
  await tx(null, async (transaction) => {
    await w.destroy({ transaction });
    await audit(req.admin, 'delete', 'wrestler', w.id, { name: w.name }, transaction);
  });
  await Promise.all([w.photo, w.cutout].map(removePublic));
  res.json({ message: 'Бөх устлаа.' });
});

// photo = энгийн зураг, cutout = дэвсгэргүй зураг
for (const field of ['photo', 'cutout']) {
  router.post(`/:id/${field}`, upload, async (req, res) => {
    const w = await find(req.params.id);
    const old = w[field];
    await w.update({ [field]: await savePublic(req.file) });
    await audit(req.admin, 'update', 'wrestler', w.id, { fields: [field] });
    await removePublic(old);
    res.json(view(w));
  });
}

// Буруу хүнд өгсөн бөхийн эрхийг салгана
router.delete('/:id/user', requireOwner, async (req, res) => {
  const w = await find(req.params.id);
  if (!w.userId) throw conflict('Энэ бөх хэрэглэгчтэй холбогдоогүй байна.');
  await tx(null, async (transaction) => {
    await w.update({ userId: null }, { transaction });
    await audit(req.admin, 'unlink', 'wrestler', w.id, {}, transaction);
  });
  res.json(view(w));
});

module.exports = router;
