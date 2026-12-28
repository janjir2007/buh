const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const { need } = require('./fields');
const { tokenVersionField, addSecret } = require('./account');

// Апп-ын хэрэглэгч. Google, Facebook-ээр орсон бол утас, нууц үггүй байж болно.
const User = sequelize.define('User', {
  name: need(),
  phone: { type: DataTypes.STRING, allowNull: true },
  passwordHash: { type: DataTypes.STRING, allowNull: true },
  tokenVersion: tokenVersionField(),
}, { indexes: [{ unique: true, name: 'users_phone_uq', fields: ['phone'] }] });

addSecret(User, { hashField: 'passwordHash', set: 'setPassword', check: 'checkPassword' });
module.exports = User;
