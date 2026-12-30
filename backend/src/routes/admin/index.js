const router = require('express').Router();
const { Admin, Title } = require('../../models');
const { adminLogin, checkPassword, signToken } = require('../../services/auth');
const { bad } = require('../../services/errors');
const { validate, passwordRule } = require('../../services/validate');
const { requireAdmin, requireOwner } = require('../../middleware/auth');
const limits = require('../../middleware/limits');

router.post('/login', limits.adminLogin(), async (req, res) => res.json(await adminLogin(Admin, req.body)));

router.use(requireAdmin);
router.get('/me', (req, res) => res.json(req.admin));
router.post('/me/password', async (req, res) => {
  const data = validate(req.body, { current: { label: 'Одоогийн нууц үг', raw: true, required: true }, password: passwordRule });
  if (!await checkPassword(req.admin, data.current)) throw bad('Одоогийн нууц үг буруу байна.');
  await req.admin.setPassword(data.password);
  await req.admin.save();
  res.json({ token: signToken(req.admin, 'admin') });
});
router.get('/titles', async (req, res) => res.json(await Title.findAll({ order: [['order', 'ASC']] })));

router.use('/tournaments', require('./tournaments'));
router.use('/matches', require('./matches'));
router.use('/requests', require('./requests'));
router.use('/wrestlers', require('./wrestlers'));
router.use('/altan', require('./altan'));
router.use('/point-rules', require('./pointRules'));
router.use('/admins', requireOwner, require('./admins'));
router.use('/audit', requireOwner, require('./audit'));

module.exports = router;
