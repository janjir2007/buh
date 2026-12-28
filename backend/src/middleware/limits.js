const { rateLimit, ipKeyGenerator } = require('express-rate-limit');

// Тоолуур санах ойд байна: сервер дахин асахад тэглэгдэнэ.
const MIN = 60 * 1000;
const limiter = ({ windowMs, limit, key, message, all = false }) => rateLimit({
  windowMs,
  limit,
  skipSuccessfulRequests: !all, // all биш бол зөвхөн амжилтгүй (status >= 400) хүсэлтийг тоолно
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: key,
  handler: (req, res) => res.status(429).json({ message }),
});

const ip = (req) => ipKeyGenerator(req.ip);
const phone = (req) => String(req.body?.phone ?? '').replace(/\D/g, '').slice(0, 20);
const TOO_MANY = 'Оролдлого хэт олон байна. Түр хүлээгээд дахин оролдоно уу.';

exports.adminLogin = () => limiter({
  windowMs: 15 * MIN,
  limit: 10,
  key: (req) => `${ip(req)}|${String(req.body?.username ?? '').trim().toLowerCase().slice(0, 255)}`,
  message: TOO_MANY,
});

// 1) IP + утас  2) утас, бүх IP нийлээд: олон IP-ээс таахыг хаана
exports.login = () => [
  limiter({ windowMs: 15 * MIN, limit: 10, key: (req) => `${ip(req)}|${phone(req)}`, message: TOO_MANY }),
  limiter({ windowMs: 60 * MIN, limit: 30, key: phone, message: TOO_MANY }),
];

// SMS мөнгөтэй: нэг дугаарт цагт 5. Нэг Wi-Fi, мобайл IP-г олон хүн хуваалцдаг тул IP-д 60.
exports.sendCode = () => [
  limiter({ windowMs: 60 * MIN, limit: 60, key: ip, message: TOO_MANY, all: true }),
  limiter({ windowMs: 60 * MIN, limit: 5, key: phone, message: 'Энэ дугаарт хэт олон код илгээлээ. 1 цагийн дараа дахин оролдоно уу.', all: true }),
];

// Код таахаас хамгаална
exports.useCode = () => [
  limiter({ windowMs: 60 * MIN, limit: 10, key: phone, message: TOO_MANY }),
  limiter({ windowMs: 60 * MIN, limit: 100, key: ip, message: TOO_MANY }),
];

exports.social = () => limiter({ windowMs: 15 * MIN, limit: 30, key: ip, message: TOO_MANY });
exports.password = () => limiter({ windowMs: 15 * MIN, limit: 10, key: (req) => `u${req.user.id}`, message: TOO_MANY });
