const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { jwtSecret } = require('../config/env');
const { ApiError, bad } = require('./errors');
const { validate } = require('./validate');

// Хэрэглэгч олдоогүй үед ч bcrypt ажиллуулж, хариу өгөх хугацааг ижил болгоно
const DUMMY_HASH = bcrypt.hashSync('no-such-user', 10);

// Хугацаанаас өмнө ч tokenVersion (нууц үг солих, сэргээх) хуучин token-г шууд хаана
const TOKEN_TTL = { admin: '7d', user: '90d' };

// type: 'admin' | 'user'. Нэг төрлийн token нөгөө талд хүчингүй.
const signToken = (account, type) => jwt.sign(
  { id: account.id, type, v: account.tokenVersion }, jwtSecret, { algorithm: 'HS256', expiresIn: TOKEN_TTL[type] },
);

function verifyToken(token, type) {
  try {
    const payload = jwt.verify(token, jwtSecret, { algorithms: ['HS256'] });
    return payload.type === type ? payload : null;
  } catch {
    return null;
  }
}

const checkPassword = (account, password) => (account?.passwordHash
  ? account.checkPassword(password)
  : bcrypt.compare(password, DUMMY_HASH).then(() => false));

// Нууц үгтэй хэрэглэгчээс эрсдэлтэй үйлдлийн өмнө асууна
async function confirmPassword(user, password) {
  if (!await checkPassword(user, password)) throw bad('Одоогийн нууц үг буруу байна.');
}
const currentRule = { label: 'Одоогийн нууц үг', raw: true, required: true };

async function adminLogin(Admin, body) {
  const { username, password } = validate(body, {
    username: { label: 'Нэвтрэх нэр', required: true },
    password: { label: 'Нууц үг', required: true, raw: true },
  });
  const admin = await Admin.findOne({ where: { username: username.toLowerCase() } });
  if (!await checkPassword(admin, password)) throw new ApiError(401, 'Нэвтрэх нэр эсвэл нууц үг буруу байна.');
  if (!admin.active) throw new ApiError(403, 'Таны эрх идэвхгүй байна.');
  return { token: signToken(admin, 'admin'), admin };
}

async function userLogin(User, body) {
  const { phone, password } = validate(body, {
    phone: { label: 'Утас', required: true, max: 20 },
    password: { label: 'Нууц үг', required: true, raw: true },
  });
  const user = await User.findOne({ where: { phone } });
  if (!await checkPassword(user, password)) throw new ApiError(401, 'Утас эсвэл нууц үг буруу байна.');
  return user;
}

module.exports = { adminLogin, userLogin, signToken, verifyToken, checkPassword, confirmPassword, currentRule };
