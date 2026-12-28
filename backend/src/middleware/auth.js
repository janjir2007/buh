const { Admin, User, Wrestler } = require('../models');
const { verifyToken } = require('../services/auth');
const { ApiError, forbidden } = require('../services/errors');

async function load(req, Model, type) {
  const [scheme = '', token] = (req.headers.authorization || '').split(' ');
  if (scheme.toLowerCase() !== 'bearer' || !token) return null;
  const payload = verifyToken(token, type);
  if (!payload) return null;
  // Хүсэлт бүрт DB-ээс шалгана: устгасан хэрэглэгч, идэвхгүй админ, хуучин token шууд хаагдана
  const account = await Model.findByPk(payload.id);
  if (!account || payload.v !== account.tokenVersion) return null;
  if (type === 'admin' && !account.active) return null;
  return account;
}

async function requireAdmin(req, res, next) {
  req.admin = await load(req, Admin, 'admin');
  if (!req.admin) throw new ApiError(401, 'Админ эрхээр нэвтэрнэ үү.');
  next();
}

function requireOwner(req, res, next) {
  if (req.admin.role !== 'owner') throw forbidden('Зөвхөн эзэмшигч админ энэ үйлдлийг хийнэ.');
  next();
}

async function requireUser(req, res, next) {
  req.user = await load(req, User, 'user');
  if (!req.user) throw new ApiError(401, 'Нэвтэрнэ үү.');
  next();
}

// requireUser-ийн дараа. Зөвхөн админ баталж холбосон бөх, зөвхөн өөрийнх нь мэдээлэл.
async function requireWrestler(req, res, next) {
  req.wrestler = await Wrestler.findOne({ where: { userId: req.user.id }, include: ['title'] });
  if (!req.wrestler) throw forbidden('Энэ хэсэг зөвхөн баталгаажсан бөхөд нээлттэй.');
  next();
}

module.exports = { requireAdmin, requireOwner, requireUser, requireWrestler };
