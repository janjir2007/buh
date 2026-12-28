const router = require('express').Router();
const { User } = require('../../models');
const { userLogin, signToken } = require('../../services/auth');
const { sendCode, useCode } = require('../../services/sms');
const { socialLogin } = require('../../services/social');
const { conflict } = require('../../services/errors');
const { validate, passwordRule } = require('../../services/validate');
const { SOCIAL_PROVIDERS } = require('../../config/constants');
const limits = require('../../middleware/limits');
const { meView } = require('./me');

const phone = { label: 'Утас', type: 'phone', required: true };
const code = { label: 'Код', required: true, max: 10 };
const session = async (user) => ({ token: signToken(user, 'user'), user: await meView(user) });

const assertFree = async (value) => {
  if (await User.count({ where: { phone: value } })) throw conflict('Энэ утасны дугаар бүртгэлтэй байна. Нэвтэрнэ үү.');
};

router.post('/register/code', ...limits.sendCode(), async (req, res) => {
  const data = validate(req.body, { phone });
  await assertFree(data.phone);
  await sendCode(data.phone, 'register');
  res.json({ message: 'Код илгээлээ. Мессежээ шалгана уу.' });
});

router.post('/register', ...limits.useCode(), async (req, res) => {
  const data = validate(req.body, { name: { label: 'Нэр', required: true, max: 100 }, phone, password: passwordRule, code });
  await assertFree(data.phone);
  const user = await useCode(data.phone, 'register', data.code, async (transaction) => {
    const u = User.build({ name: data.name, phone: data.phone });
    await u.setPassword(data.password);
    return u.save({ transaction });
  });
  res.status(201).json(await session(user));
});

router.post('/login', ...limits.login(), async (req, res) => res.json(await session(await userLogin(User, req.body))));

// Дугаар бүртгэлтэй эсэхийг хэлэхгүй: хариу үргэлж ижил
router.post('/reset/code', ...limits.sendCode(), async (req, res) => {
  const data = validate(req.body, { phone });
  if (await User.count({ where: { phone: data.phone } })) await sendCode(data.phone, 'reset');
  res.json({ message: 'Код илгээлээ. Мессежээ шалгана уу.' });
});

// Нууц үг солигдмогц бусад төхөөрөмж гарна (tokenVersion)
router.post('/reset', ...limits.useCode(), async (req, res) => {
  const data = validate(req.body, { phone, password: passwordRule, code });
  const user = await useCode(data.phone, 'reset', data.code, async (transaction) => {
    const u = await User.findOne({ where: { phone: data.phone }, transaction, rejectOnEmpty: true });
    await u.setPassword(data.password);
    return u.save({ transaction });
  });
  res.json(await session(user));
});

for (const provider of SOCIAL_PROVIDERS) {
  router.post(`/${provider}`, limits.social(), async (req, res) => {
    const { token } = validate(req.body, { token: { label: 'Token', required: true, max: 5000 } });
    res.json(await session(await socialLogin(provider, token)));
  });
}

module.exports = router;
