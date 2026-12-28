const { AuditLog } = require('../models');

// Үйлдэлтэй нэг transaction дотор бичнэ. data-д утас, нууц үг, зургийн нэр хийхгүй.
module.exports = (admin, action, entity, entityId, data = {}, transaction) => AuditLog.create({
  adminId: admin?.id ?? null, adminName: admin?.name ?? 'Систем', action, entity, entityId, data,
}, { transaction });
