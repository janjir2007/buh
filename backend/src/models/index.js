const sequelize = require('../config/database');
const User = require('./User');
const Admin = require('./Admin');
const accounts = require('./accounts');
const wrestlers = require('./wrestlers');
const tournaments = require('./tournaments');
const requests = require('./requests');
const altan = require('./altan');

const { SocialAccount, Follow, TournamentReminder, NotificationSetting, Notification, AuditLog } = accounts;
const { Title, Wrestler, WrestlerTitle, NaadamResult, SeasonRecord } = wrestlers;
const { PointRule, Tournament, Match, PointEntry } = tournaments;
const { Entry, RoleRequest, TitleRequest, ProfileChange } = requests;
const { Season, Team, TeamEntry, TeamMember, TeamCoach, Meeting, TeamBout } = altan;

function link(Child, Parent, as, name, { onDelete = 'RESTRICT', required = true, many } = {}) {
  const options = { foreignKey: { name, allowNull: !required }, onDelete, onUpdate: 'CASCADE' };
  Child.belongsTo(Parent, { as, ...options });
  if (many) Parent.hasMany(Child, { as: many, ...options });
}
const cascade = { onDelete: 'CASCADE' };
const optional = { onDelete: 'SET NULL', required: false };

// Хэрэглэгч устахад түүний мэдээлэл хамт устна, бөх нь үлдэнэ (userId = null)
for (const [Model, many] of [[SocialAccount, 'socialAccounts'], [Follow, 'follows'], [TournamentReminder, 'reminders'], [Notification, 'notifications'],
  [NotificationSetting, 'settings'], [RoleRequest, 'roleRequests']]) {
  link(Model, User, 'user', 'userId', { ...cascade, many });
}
link(Wrestler, User, 'user', 'userId', optional);
link(Wrestler, Title, 'title', 'titleId', { required: false });

link(TournamentReminder, Tournament, 'tournament', 'tournamentId', cascade);
link(Follow, Wrestler, 'wrestler', 'wrestlerId', cascade);
link(WrestlerTitle, Wrestler, 'wrestler', 'wrestlerId', { ...cascade, many: 'titles' });
link(WrestlerTitle, Title, 'title', 'titleId');
link(NaadamResult, Wrestler, 'wrestler', 'wrestlerId', { ...cascade, many: 'naadamResults' });
link(SeasonRecord, Wrestler, 'wrestler', 'wrestlerId', { ...cascade, many: 'seasonRecords' });

// Барилдсан, оноотой бөхийг устгахгүй
link(Tournament, PointRule, 'pointRule', 'pointRuleId');
link(Tournament, Wrestler, 'champion', 'championId', { required: false });
link(Match, Tournament, 'tournament', 'tournamentId', { ...cascade, many: 'matches' });
link(Match, Wrestler, 'red', 'redId');
link(Match, Wrestler, 'blue', 'blueId', { required: false });
link(Match, Wrestler, 'winner', 'winnerId', { required: false });
link(PointEntry, Wrestler, 'wrestler', 'wrestlerId', { many: 'pointEntries' });
link(PointEntry, Tournament, 'tournament', 'tournamentId', { required: false });

link(Entry, Tournament, 'tournament', 'tournamentId', { ...cascade, many: 'entries' });
link(Entry, Wrestler, 'wrestler', 'wrestlerId');
link(RoleRequest, Wrestler, 'wrestler', 'wrestlerId', optional);
link(TitleRequest, Wrestler, 'wrestler', 'wrestlerId', cascade);
link(TitleRequest, Title, 'title', 'titleId');
link(ProfileChange, Wrestler, 'wrestler', 'wrestlerId', cascade);
for (const Model of [Entry, RoleRequest, TitleRequest, ProfileChange]) link(Model, Admin, 'decidedBy', 'decidedById', optional);
link(AuditLog, Admin, 'admin', 'adminId', optional);

// Алтан цом. Барилдсан бөх, багийг устгахгүй; улирлыг зөвхөн services/altan.js-ийн removeSeason устгана.
link(TeamEntry, Season, 'season', 'seasonId', { many: 'entries' });
link(TeamEntry, Team, 'team', 'teamId', { many: 'entries' });
link(TeamMember, Season, 'season', 'seasonId');
link(TeamMember, TeamEntry, 'entry', 'teamEntryId', { ...cascade, many: 'members' });
link(TeamMember, Wrestler, 'wrestler', 'wrestlerId');
link(TeamCoach, TeamEntry, 'entry', 'teamEntryId', { ...cascade, many: 'coaches' });
link(Meeting, Season, 'season', 'seasonId', { many: 'meetings' });
link(Meeting, TeamEntry, 'home', 'homeId');
link(Meeting, TeamEntry, 'away', 'awayId');
link(TeamBout, Meeting, 'meeting', 'meetingId', { ...cascade, many: 'bouts' });
link(TeamBout, Wrestler, 'home', 'homeId');
link(TeamBout, Wrestler, 'away', 'awayId');
link(TeamBout, Wrestler, 'winner', 'winnerId', { required: false });

module.exports = { sequelize, User, Admin, ...accounts, ...wrestlers, ...tournaments, ...requests, ...altan };
