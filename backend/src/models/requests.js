// Холбоо шийддэг 4 хүсэлт. Батлах хүртэл нийтийн мэдээлэл өөрчлөгдөхгүй.
const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const { ENTRY_STATUSES, REQUEST_STATUSES, PROFILE_FIELDS, TITLE_LEVELS } = require('../config/constants');
const { need, str, int, maybeInt, oneOf } = require('./fields');

const decision = (statuses = REQUEST_STATUSES) => ({
  status: oneOf(statuses, 'pending'),
  reason: str(),
  decidedAt: { type: DataTypes.DATE, allowNull: true },
});

const Entry = sequelize.define('Entry', decision(ENTRY_STATUSES), {
  indexes: [{ name: 'entries_tournament_idx', fields: ['tournament_id', 'status'] }],
});

const RoleRequest = sequelize.define('RoleRequest', {
  name: need(),
  aimag: need(),
  titleLevel: { type: DataTypes.STRING, allowNull: true, validate: { isIn: [TITLE_LEVELS] } },
  photo: need(), // хувийн файлын нэр
  ...decision(),
});

const TitleRequest = sequelize.define('TitleRequest', {
  year: int(),
  naadam: need(),
  photo: need(), // хувийн файлын нэр
  ...decision(),
});

const ProfileChange = sequelize.define('ProfileChange', {
  field: oneOf(PROFILE_FIELDS),
  oldValue: str(),
  newValue: need(),
  // Зөвхөн утас: шинэ дугаарыг кодоор баталсан хэрэглэгч. null бол зөвшөөрч болохгүй.
  verifiedUserId: maybeInt(),
  ...decision(),
});

module.exports = { Entry, RoleRequest, TitleRequest, ProfileChange };
