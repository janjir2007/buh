import 'models.dart';

// Алтан цомын 3 хариу (GET /altan, /altan/teams/:id, /altan/meetings/:id).
// Оноо, байр, хожигч, давааг сервер бодсон: энд зөвхөн уншина.

String _s(Object? v) => v is String ? v : '';
int _i(Object? v) => v is num ? v.toInt() : 0;
int? _n(Object? v) => v is num ? v.toInt() : null;
DateTime? _time(Object? v) => v is String ? DateTime.tryParse(v)?.toUtc() : null;

class Season {
  final String name;
  final bool finished;
  final int lineupSize, playoffTeams, totalBouts, winningScore;
  Season(Json j)
    : name = _s(j['name']),
      finished = j['status'] == 'finished',
      lineupSize = _i(j['lineupSize']),
      playoffTeams = _i(j['playoffTeams']),
      totalBouts = _i(j['totalBouts']),
      winningScore = _i(j['winningScore']);
}

class Team {
  final int id;
  final String name, shortName, letters;

  /// "#RRGGBB"
  final String color;
  final String? logo;
  Team(Json j)
    : id = _i(j['id']),
      name = _s(j['name']),
      shortName = _s(j['shortName']).isEmpty ? _s(j['name']) : _s(j['shortName']),
      letters = _s(j['letters']),
      color = _s(j['color']),
      logo = j['logo'] as String?;
}

/// Уулзалт: жагсаалтын мөр. Дүнд [date], товлосонд [startsAt] ирнэ.
class Meeting {
  final int id, homeScore, awayScore;
  final String stage, status, date, location;
  final int? round, winnerTeamId;
  final DateTime? startsAt;
  final Team home, away;
  Meeting(Json j)
    : id = _i(j['id']),
      homeScore = _i(j['homeScore']),
      awayScore = _i(j['awayScore']),
      stage = _s(j['stage']),
      status = _s(j['status']),
      date = _s(j['date']),
      location = _s(j['location']),
      round = _n(j['round']),
      winnerTeamId = _n(j['winnerTeamId']),
      startsAt = _time(j['startsAt']),
      home = Team(asJson(j['home'])),
      away = Team(asJson(j['away']));

  Team? get winner => winnerTeamId == null
      ? null
      : winnerTeamId == home.id
      ? home
      : away;
}

class Standing {
  final int rank, played, wins, losses;
  final bool playoff;
  Standing(Json j) : rank = _i(j['rank']), played = _i(j['played']), wins = _i(j['wins']), losses = _i(j['losses']), playoff = j['playoff'] == true;

  /// Улиралд хараахан нэг ч баг барилдаагүй: бүгд 1-р байр. (Хэн нэг нь барилдсан бол 1-р байрынх нь заавал хожилтой.)
  bool get nobodyPlayed => rank == 1 && played == 0;
}

class StandingRow {
  final Standing standing;
  final Team team;
  StandingRow(Json j) : standing = Standing(j), team = Team(asJson(j['team']));
}

class AltanHome {
  final Season? season;
  final List<Meeting> live, next, results;
  final List<StandingRow> table;
  AltanHome(Json j)
    : season = j['season'] is Map ? Season(asJson(j['season'])) : null,
      live = asList(j['live'], Meeting.new),
      next = asList(j['next'], Meeting.new),
      results = asList(j['results'], Meeting.new),
      table = asList(j['table'], StandingRow.new);
}

class Bout {
  final int id, round;
  final WrestlerCard home, away;
  final int? winnerId;
  final DateTime? finishedAt;
  Bout(Json j)
    : id = _i(j['id']),
      round = _i(j['round']),
      home = WrestlerCard(asJson(j['home'])),
      away = WrestlerCard(asJson(j['away'])),
      winnerId = _n(j['winnerId']),
      finishedAt = _time(j['finishedAt']);

  WrestlerCard? get winner => winnerId == null
      ? null
      : winnerId == home.id
      ? home
      : away;
}

/// Нэг бөх энэ уулзалтад хэдийг давсан
class BoutWrestler {
  final WrestlerCard card;
  final int wins;

  /// false: солигдож гарсан
  final bool active;
  BoutWrestler(Json j) : card = WrestlerCard(j), wins = _i(j['wins']), active = j['active'] == true;
}

class MeetingPage extends Meeting {
  final DateTime? serverTime;
  final bool resultOnly;
  final int winningScore, totalBouts, lineupSize, doneBouts;
  final List<Bout> live;
  final Bout? lastResult;
  final List<BoutWrestler> homeWrestlers, awayWrestlers;
  MeetingPage(super.j)
    : serverTime = _time(j['serverTime']),
      resultOnly = j['resultOnly'] == true,
      winningScore = _i(j['winningScore']),
      totalBouts = _i(j['totalBouts']),
      lineupSize = _i(j['lineupSize']),
      doneBouts = _i(j['doneBouts']),
      live = asList(j['boutsLive'], Bout.new),
      lastResult = j['lastResult'] is Map ? Bout(asJson(j['lastResult'])) : null,
      homeWrestlers = asList(j['homeWrestlers'], BoutWrestler.new),
      awayWrestlers = asList(j['awayWrestlers'], BoutWrestler.new);

  bool get isLive => status == 'live';
  bool get allDone => totalBouts > 0 && doneBouts >= totalBouts;
}

/// Багийн хуудасны дүн: тухайн багийн талаас
class TeamResult {
  final int id, score, opponentScore;
  final int? round;
  final String stage, date;
  final bool won;
  final Team opponent;
  TeamResult(Json j)
    : id = _i(j['id']),
      score = _i(j['score']),
      opponentScore = _i(j['opponentScore']),
      round = _n(j['round']),
      stage = _s(j['stage']),
      date = _s(j['date']),
      won = j['won'] == true,
      opponent = Team(asJson(j['opponent']));
}

typedef NextMeeting = ({int id, DateTime? startsAt, String location, Team opponent});
typedef Company = ({String name, int? since});
typedef Coach = ({WrestlerCard card, String title, bool honored});
typedef Member = ({WrestlerCard card, bool captain});

class TeamPage {
  final Team team;
  final String subtitle, about;
  final List<Company> companies;
  final Standing? standing;
  final List<Coach> coaches;
  final List<Member> members;
  final Meeting? live;
  final NextMeeting? next;
  final List<TeamResult> results;

  TeamPage(Json j)
    : team = Team(asJson(j['team'])),
      subtitle = _s(asJson(j['team'])['subtitle']),
      about = _s(asJson(j['team'])['about']),
      companies = asList(asJson(j['team'])['companies'], (c) => (name: _s(c['name']), since: _n(c['since']))),
      standing = j['standing'] is Map ? Standing(asJson(j['standing'])) : null,
      // Дасгалжуулагчийн зургийг бөхийнхтэй ижил харуулна
      coaches = asList(j['coaches'], (c) => (card: WrestlerCard({'name': c['name'], 'photo': c['photo']}), title: _s(c['title']), honored: c['honored'] == true)),
      members = asList(j['members'], (m) => (card: WrestlerCard(m), captain: m['captain'] == true)),
      live = j['live'] is Map ? Meeting(asJson(j['live'])) : null,
      next = j['next'] is Map ? _next(asJson(j['next'])) : null,
      results = asList(j['results'], TeamResult.new);

  static NextMeeting _next(Json j) => (id: _i(j['id']), startsAt: _time(j['startsAt']), location: _s(j['location']), opponent: Team(asJson(j['opponent'])));
}

/// "Давлаа!"-г хэзээ харуулахыг шийднэ: хуудас нээлттэй байхад гарсан шинэ дүн бүрд нэг удаа.
/// Дүн бүрийн цаг өмнөхөөсөө хойш байдаг. Тиймээс буцаасны дараа эргэж гарч ирсэн хуучин дүн тоологдохгүй,
/// харин ижил барилдааны шинээр оруулсан дүн нь шинэ гэж тооцогдоно.
class NewResult {
  /// Интернэт тасарч, эсвэл апп ард байж байгаад сэргэхэд үүнээс өмнөх дүн хуучин
  static const fresh = Duration(minutes: 1);
  DateTime? _newest;

  Bout? read(MeetingPage m) {
    final last = m.lastResult, at = last?.finishedAt, before = _newest;
    if (before == null) {
      // Нээхээс өмнөх дүнгүүд
      _newest = at ?? m.serverTime ?? DateTime.utc(0);
      return null;
    }
    if (at == null || !at.isAfter(before)) return null;
    _newest = at;
    return m.serverTime != null && m.serverTime!.difference(at) > fresh ? null : last;
  }
}
