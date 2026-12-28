const path = require('path');
// Аль хэдийн тавигдсан орчны хувьсагчийг (жишээ нь тест дэх DB_NAME) .env дарж бичихгүй
require('dotenv').config({ path: path.join(__dirname, '../../.env'), quiet: true });

const dir = (value, fallback) => (value ? path.resolve(value) : path.join(__dirname, '../..', fallback));

// Сервер асах боломжгүй шалтгаан. Асаж болох бол null.
function configError(env = process.env) {
  if (!env.JWT_SECRET) return 'JWT_SECRET тохируулаагүй байна. backend/.env файлаа шалгана уу.';
  const modes = ['SMS_MODE', 'SOCIAL_MODE', 'PUSH_MODE'];
  const unknown = modes.filter((k) => (env[k] || 'mock') !== 'mock');
  if (unknown.length) return `${unknown.join(', ')}: одоогоор зөвхөн "mock" горим бий.`;
  if (env.NODE_ENV === 'production') return `Production орчинд mock горимтой (${modes.join(', ')}) сервер асахгүй.`;
  return null;
}

module.exports = {
  configError,
  port: Number(process.env.PORT) || 4400,
  jwtSecret: process.env.JWT_SECRET,
  trustProxy: Number(process.env.TRUST_PROXY) || 0,
  // Таслалаар тусгаарласан жагсаалт. Хоосон бол бүх origin-ийг зөвшөөрнө.
  corsOrigins: (process.env.CORS_ORIGIN || '').split(',').map((o) => o.trim()).filter(Boolean),
  // Нийтийн зураг (бөхийн зураг): /uploads/...
  uploadDir: dir(process.env.UPLOAD_DIR, 'uploads'),
  // Үнэмлэх, гэрчилгээ: static-аар хэзээ ч гарахгүй, зөвхөн админ API-аар
  privateDir: dir(process.env.PRIVATE_DIR, 'private-uploads'),
  // "Өнөөдөр", бүртгэлийн хугацааг үргэлж Улаанбаатарын цагаар тооцно (серверийн цагийн бүсээс үл хамаарна)
  timeZone: 'Asia/Ulaanbaatar',
};
