const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');
const { TOURNAMENT_STATUSES, MATCH_STATUSES } = require('../config/constants');
const { need, str, int, bool, maybeInt, oneOf } = require('./fields');

const date = () => ({ type: DataTypes.DATEONLY, allowNull: true });
const time = () => ({ type: DataTypes.DATE, allowNull: true });

const PointRule = sequelize.define('PointRule', {
  name: need(),
  participationBonus: int(0),
  firstPaidRound: int(1),
  // { "1": 50, "2": 100, ... }
  pointsByRoundsWon: need(DataTypes.JSONB),
  // Чөлөөтэй давсан (bye) давааг давсанд тооцох эсэх (docs/QUESTIONS.md #2)
  byeCounts: bool(true),
}, { indexes: [{ unique: true, name: 'point_rules_name_uq', fields: ['name'] }] });

const Tournament = sequelize.define('Tournament', {
  name: need(),
  date: need(DataTypes.DATEONLY),
  registrationOpensAt: date(),
  registrationClosesAt: date(),
  location: str(),
  size: int(),
  status: oneOf(TOURNAMENT_STATUSES, 'draft'),
  // 0 = эхлээгүй
  currentRound: int(0),
  // Ажилтан оноолтыг нь баталсан хамгийн сүүлийн даваа. currentRound-оос бага бол шинэ оноолт хараахан нууц.
  confirmedRound: int(0),
  startedAt: time(),
  finishedAt: time(),
}, { indexes: [{ name: 'tournaments_status_idx', fields: ['status', 'date'] }] });

const Match = sequelize.define('Match', {
  round: int(),
  position: int(),
  status: oneOf(MATCH_STATUSES, 'pending'),
  bye: bool(false),
  startedAt: time(),
  finishedAt: time(),
  redReadyAt: time(),
  blueReadyAt: time(),
  // Дүн орсон дараалал: "сүүлийн дүн"-г цагаар биш энүүгээр тодорхойлно
  resultNo: maybeInt(),
  // Дүн нь хэдэн удаа буцаагдсан: илгээгдээгүй хуучин дүнг таньж хаана
  undoNo: int(0),
}, {
  indexes: [
    { unique: true, name: 'matches_position_uq', fields: ['tournament_id', 'round', 'position'] },
    { name: 'matches_red_idx', fields: ['red_id'] },
    { name: 'matches_blue_idx', fields: ['blue_id'] },
    // /me/follows: дагасан бөхийн өнөөдрийн ялалт
    { name: 'matches_winner_idx', fields: ['winner_id'] },
  ],
});

const PointEntry = sequelize.define('PointEntry', {
  date: need(DataTypes.DATEONLY),
  points: int(),
  roundsWon: maybeInt(),
  source: oneOf(['match', 'import']),
}, {
  indexes: [
    { unique: true, name: 'point_entries_tournament_uq', fields: ['wrestler_id', 'tournament_id'] },
    { name: 'point_entries_date_idx', fields: ['date'] },
  ],
});

module.exports = { PointRule, Tournament, Match, PointEntry };
