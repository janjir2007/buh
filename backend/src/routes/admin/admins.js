const router = require('express').Router();
const { Admin } = require('../../models');
const { ADMIN_ROLES } = require('../../config/constants');
const audit = require('../../services/audit');
const { bad } = require('../../services/errors');
const { validate, passwordRule, searchWhere, paginate, findOr404 } = require('../../services/validate');

const schema = {
  name: { label: 'Нэр', required: true },
  username: { label: 'Нэвтрэх нэр', type: 'username', required: true },
  role: { label: 'Эрх', enum: ADMIN_ROLES },
  active: { label: 'Идэвхтэй', type: 'bool' },
};

router.get('/', async (req, res) => {
  res.json(await paginate(Admin, req, { where: searchWhere(req, ['name', 'username']), order: [['id', 'ASC']] }));
});

router.get('/:id', async (req, res) => res.json(await findOr404(Admin, req.params.id)));

router.post('/', async (req, res) => {
  const { password, ...data } = validate(req.body, { ...schema, password: passwordRule });
  const admin = Admin.build(data);
  await admin.setPassword(password);
  await admin.save();
  await audit(req.admin, 'create', 'admin', admin.id, { username: admin.username, role: admin.role });
  res.status(201).json(admin);
});

// Өөрийгөө хааж, системийг эзэмшигчгүй үлдээхээс хамгаална
router.put('/:id', async (req, res) => {
  const admin = await findOr404(Admin, req.params.id);
  const { password, ...data } = validate(req.body, { ...schema, password: passwordRule }, { partial: true });
  if (admin.id === req.admin.id && (data.active === false || (data.role && data.role !== 'owner'))) {
    throw bad('Өөрийн эрхийг хасах эсвэл идэвхгүй болгох боломжгүй.');
  }
  admin.set(data);
  if (password) await admin.setPassword(password);
  await admin.save();
  await audit(req.admin, 'update', 'admin', admin.id, { fields: Object.keys(data), passwordChanged: Boolean(password) });
  res.json(admin);
});

router.delete('/:id', async (req, res) => {
  const admin = await findOr404(Admin, req.params.id);
  if (admin.id === req.admin.id) throw bad('Өөрийгөө устгах боломжгүй.');
  await admin.destroy();
  await audit(req.admin, 'delete', 'admin', admin.id, { username: admin.username });
  res.json({ message: 'Админ устгагдлаа.' });
});

module.exports = router;
