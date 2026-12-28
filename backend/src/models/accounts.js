// Нэвтрэлт, хэрэглэгчийн туслах хүснэгтүүд
const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const { SOCIAL_PROVIDERS } = require('../config/constants');
const { need, int, bool, str, oneOf } = require('./fields');

const SocialAccount = sequelize.define('SocialAccount', {
  provider: oneOf(SOCIAL_PROVIDERS),
  providerId: need(),
}, { indexes: [{ unique: true, name: 'social_accounts_provider_uq', fields: ['provider', 'provider_id'] }] });

// Кодыг өөрөөр нь хадгалахгүй, зөвхөн HMAC
const SmsCode = sequelize.define('SmsCode', {
  phone: need(),
  purpose: oneOf(['register', 'reset', 'phone']),
  codeHash: need(),
  expiresAt: need(DataTypes.DATE),
  attempts: int(0),
}, { indexes: [{ unique: true, name: 'sms_codes_phone_purpose_uq', fields: ['phone', 'purpose'] }] });

const Follow = sequelize.define('Follow', {}, {
  indexes: [{ unique: true, name: 'follows_user_wrestler_uq', fields: ['user_id', 'wrestler_id'] }],
});

// "Надад сануулаарай". Огноог хуулж хадгалахгүй: тэмцээний өдөр өөрчлөгдвөл сануулга дагана.
const TournamentReminder = sequelize.define('TournamentReminder', {}, {
  indexes: [{ unique: true, name: 'tournament_reminders_user_uq', fields: ['user_id', 'tournament_id'] }],
});

const NotificationSetting = sequelize.define('NotificationSetting', {
  followedMatch: bool(true),
  followedResult: bool(true),
  newTournament: bool(false),
}, { indexes: [{ unique: true, name: 'notification_settings_user_uq', fields: ['user_id'] }] });

const Notification = sequelize.define('Notification', {
  type: need(),
  title: need(),
  body: str(),
  data: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
  readAt: { type: DataTypes.DATE, allowNull: true },
}, { indexes: [{ name: 'notifications_user_idx', fields: ['user_id', 'id'] }] });

const AuditLog = sequelize.define('AuditLog', {
  // Ажилтан устсан ч хэн хийсэн нь үлдэнэ
  adminName: need(),
  action: need(),
  entity: need(),
  entityId: int(),
  data: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
}, { updatedAt: false, indexes: [{ name: 'audit_logs_entity_idx', fields: ['entity', 'entity_id'] }] });

module.exports = { SocialAccount, SmsCode, Follow, TournamentReminder, NotificationSetting, Notification, AuditLog };
