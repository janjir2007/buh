// Алтан цом: багуудын лиг. Тэмцээн (Tournament/Match), чансаа, жилийн дүнтэй холбоогүй:
// энд PointEntry, SeasonRecord хэзээ ч бичигдэхгүй (docs/QUESTIONS.md).
const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const { MATCH_STATUSES, MEETING_STAGES, MEETING_STATUSES, SEASON_STATUSES } = require('../config/constants');
const { need, str, text, int, bool, maybeInt, oneOf } = require('./fields');

const time = () => ({ type: DataTypes.DATE, allowNull: true });
const image = () => ({ type: DataTypes.STRING, allowNull: true });

// Дүрэм (албан журам ирээгүй) улирал бүрд тохиргоо болж хадгалагдана. Ялах оноог эндээс тооцно: services/altan.js.
const Season = sequelize.define('Season', {
  name: need(),
  rounds: int(),
  lineupSize: int(5),
  squadSize: int(8),
  playoffTeams: int(4),
  status: oneOf(SEASON_STATUSES, 'draft'),
  startedAt: time(),
  finishedAt: time(),
});

const Team = sequelize.define('Team', {
  name: need(),
  // Хоосон бол бүтэн нэрийг харуулна
  shortName: str(),
  letters: need(),
  color: need(), // #RRGGBB
  subtitle: str(),
  about: text(),
  companies: { type: DataTypes.JSONB, allowNull: false, defaultValue: [] }, // [{ name, since }]
  logo: image(),
}, { indexes: [{ unique: true, name: 'teams_name_uq', fields: ['name'] }] });

// Багийн нэг улирлын оролцоо
const TeamEntry = sequelize.define('TeamEntry', {}, {
  indexes: [{ unique: true, name: 'team_entries_uq', fields: ['season_id', 'team_id'] }],
});

const TeamMember = sequelize.define('TeamMember', {
  captain: bool(false),
  order: int(),
}, {
  indexes: [
    // Нэг улиралд нэг бөх нэг л багт. season_id-г үүний тулд давхар хадгална.
    { unique: true, name: 'team_members_season_uq', fields: ['season_id', 'wrestler_id'] },
    { name: 'team_members_entry_idx', fields: ['team_entry_id', 'order'] },
  ],
});

const TeamCoach = sequelize.define('TeamCoach', {
  name: need(),
  title: str(),
  honored: bool(false), // гавьяат
  photo: image(),
}, { indexes: [{ name: 'team_coaches_entry_idx', fields: ['team_entry_id'] }] });

// Хоёр багийн уулзалт
const Meeting = sequelize.define('Meeting', {
  stage: oneOf(MEETING_STAGES, 'league'),
  round: maybeInt(), // зөвхөн league
  startsAt: need(DataTypes.DATE),
  location: str(),
  status: oneOf(MEETING_STATUSES, 'scheduled'),
  // Зөвхөн эцсийн оноог гараар оруулсан хуучин уулзалт: барилдаангүй
  resultOnly: bool(false),
  // Зөвхөн дууссан уулзалтад. Явагдаж байхад барилдаанаас тоолно.
  homeScore: maybeInt(),
  awayScore: maybeInt(),
  startedAt: time(),
  finishedAt: time(),
  // Дүн орсон дараалал. Оноо засахад шинэчлэгдэнэ: хоёр ажилтны нэг нь нөгөөгөө дарж бичихгүй.
  resultNo: maybeInt(),
  // Хэдэн удаа дахин нээсэн
  undoNo: int(0),
}, { indexes: [{ name: 'meetings_season_idx', fields: ['season_id', 'status', 'starts_at'] }] });

const TeamBout = sequelize.define('TeamBout', {
  round: int(),
  position: int(),
  status: oneOf(MATCH_STATUSES, 'pending'),
  startedAt: time(),
  finishedAt: time(),
  resultNo: maybeInt(),
  undoNo: int(0),
}, {
  indexes: [
    { unique: true, name: 'team_bouts_position_uq', fields: ['meeting_id', 'round', 'position'] },
    // Нэг даваанд нэг удаа, нэг өрсөлдөгчтэй нэг л удаа
    { unique: true, name: 'team_bouts_home_uq', fields: ['meeting_id', 'round', 'home_id'] },
    { unique: true, name: 'team_bouts_away_uq', fields: ['meeting_id', 'round', 'away_id'] },
    { unique: true, name: 'team_bouts_pair_uq', fields: ['meeting_id', 'home_id', 'away_id'] },
  ],
});

module.exports = { Season, Team, TeamEntry, TeamMember, TeamCoach, Meeting, TeamBout };
