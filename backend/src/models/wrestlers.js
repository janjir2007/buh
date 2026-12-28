const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const { TITLE_LEVELS } = require('../config/constants');
const { need, str, int, maybeInt, oneOf } = require('./fields');

// Цол. order их байх тусам өндөр. Болзлыг (naadamRounds, requirement) холбоо өөрчилж болно.
const Title = sequelize.define('Title', {
  level: oneOf(TITLE_LEVELS),
  name: need(),
  order: int(),
  naadamRounds: maybeInt(),
  requirement: str(),
}, { indexes: [{ unique: true, name: 'titles_name_uq', fields: ['name'] }] });

const Wrestler = sequelize.define('Wrestler', {
  name: need(),
  aimag: str(),
  sum: str(),
  club: str(), // дэвжээ
  sportsCommittee: str(), // спорт хороо
  birthDate: { type: DataTypes.DATEONLY, allowNull: true },
  height: maybeInt(),
  weight: maybeInt(),
  photo: { type: DataTypes.STRING, allowNull: true },
  // Дэвсгэргүй зураг (бөхийн нүүрэнд)
  cutout: { type: DataTypes.STRING, allowNull: true },
}, { indexes: [{ unique: true, name: 'wrestlers_user_uq', fields: ['user_id'] }] });

const WrestlerTitle = sequelize.define('WrestlerTitle', {
  year: int(),
  naadam: str(),
}, { indexes: [{ unique: true, name: 'wrestler_titles_uq', fields: ['wrestler_id', 'title_id'] }] });

const NaadamResult = sequelize.define('NaadamResult', {
  year: int(),
  rounds: int(),
}, { indexes: [{ unique: true, name: 'naadam_results_uq', fields: ['wrestler_id', 'year'] }] });

// Барилдаан бүр нь байхгүй хуучин өгөгдлийн жилийн дүн. Апп дээр барилдсан нь энд ОРОХГҮЙ (Match-аас тоолно).
const SeasonRecord = sequelize.define('SeasonRecord', {
  year: int(),
  wins: int(0),
  losses: int(0),
  source: oneOf(['import'], 'import'),
}, { indexes: [{ unique: true, name: 'season_records_uq', fields: ['wrestler_id', 'year', 'source'] }] });

module.exports = { Title, Wrestler, WrestlerTitle, NaadamResult, SeasonRecord };
