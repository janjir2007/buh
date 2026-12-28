/// Серверийн хариу. Талбар дутуу, өөр төрөлтэй ирвэл унахгүй: хоосон утга авна.
typedef Json = Map<String, Object?>;

Json asJson(Object? v) => v is Map ? v.cast<String, Object?>() : const {};
List<T> asList<T>(Object? v, T Function(Json) make) => v is List ? [for (final x in v) make(asJson(x))] : const [];
String _s(Object? v) => v is String ? v : '';
int _i(Object? v) => v is num ? v.toInt() : 0;
DateTime? _time(Object? v) => v is String ? DateTime.tryParse(v)?.toUtc() : null;

class WrestlerCard {
  final int id;
  final String name, title, aimag;
  final String? photo;

  WrestlerCard(Json j)
    : id = _i(j['id']),
      name = _s(j['name']),
      title = _s(asJson(j['title'])['name']),
      aimag = _s(j['aimag']),
      photo = j['photo'] as String?;

  static WrestlerCard? orNull(Object? v) => v is Map ? WrestlerCard(asJson(v)) : null;
}

class MatchInfo {
  final int id, round;
  final bool done;
  final WrestlerCard red;
  final WrestlerCard? blue;
  final int? winnerId;
  final DateTime? startedAt;

  MatchInfo(Json j)
    : id = _i(j['id']),
      round = _i(j['round']),
      done = j['status'] == 'done',
      red = WrestlerCard(asJson(j['red'])),
      blue = WrestlerCard.orNull(j['blue']),
      winnerId = j['winnerId'] as int?,
      startedAt = _time(j['startedAt']);

  bool has(Set<int> ids) => ids.contains(red.id) || ids.contains(blue?.id);
  WrestlerCard get winner => winnerId != null && winnerId == blue?.id ? blue! : red;
  WrestlerCard? get loser => winner == red ? blue : red;
}

class Tournament {
  final int id, daysLeft, currentRound;
  final String name, date, status;
  final bool roundConfirmed;

  Tournament(Json j)
    : id = _i(j['id']),
      daysLeft = _i(j['daysLeft']),
      currentRound = _i(j['currentRound']),
      name = _s(j['name']),
      date = _s(j['date']),
      status = _s(j['status']),
      roundConfirmed = j['roundConfirmed'] == true;
}

/// Явагдаж буй (эсвэл өнөөдөр дууссан) тэмцээний тойм
class LiveTournament extends Tournament {
  final int remaining, wrestlers, totalRounds;

  /// Хамгийн сүүлд гарсан даваа. Тэмцээн эхэлсэн ч оноолт нь гараагүй бол null.
  final int? shownRound;

  /// Тэр давааны дууссан, нийт барилдаан
  final int shownDone, shownTotal;
  final List<MatchInfo> live, next, lastResults;
  final WrestlerCard? finalWinner;

  LiveTournament(super.j)
    : remaining = _i(j['remaining']),
      wrestlers = _i(j['wrestlers']),
      totalRounds = _i(j['totalRounds']),
      shownDone = _i(asJson(j['counts'])['done']),
      shownTotal = _i(asJson(j['counts'])['total']),
      shownRound = asJson(j['counts'])['round'] as int?,
      live = asList(j['live'], MatchInfo.new),
      next = asList(j['next'], MatchInfo.new),
      lastResults = asList(j['lastResults'], MatchInfo.new),
      finalWinner = WrestlerCard.orNull(j['finalWinner']);
}

/// Нэг давааны бүх барилдаан: GET /tournaments/:id?round=N
class RoundInfo {
  final int round, total, done;
  final List<MatchInfo> matches;
  RoundInfo(Json j) : round = _i(j['round']), total = _i(j['total']), done = _i(j['done']), matches = asList(j['matches'], MatchInfo.new);
  bool get complete => total > 0 && done == total;
}

class RankRow {
  final int rank, total;
  final WrestlerCard wrestler;
  RankRow(Json j) : rank = _i(j['rank']), total = _i(j['total']), wrestler = WrestlerCard(asJson(j['wrestler']));
}

class Champion {
  final int tournamentId;
  final WrestlerCard wrestler;
  final String tournament;
  Champion(Json j)
    : tournamentId = _i(asJson(j['tournament'])['id']),
      wrestler = WrestlerCard(asJson(j['wrestler'])),
      tournament = _s(asJson(j['tournament'])['name']);
}

class HomeData {
  final DateTime? serverTime;
  final LiveTournament? live;
  final List<Tournament> upcoming;
  final Champion? lastChampion;
  final int rankingYear, currentYear;
  final List<RankRow> top;

  HomeData(Json j)
    : serverTime = _time(j['serverTime']),
      live = j['live'] is Map ? LiveTournament(asJson(j['live'])) : null,
      upcoming = asList(j['upcoming'], Tournament.new),
      lastChampion = asJson(j['lastChampion'])['wrestler'] is Map ? Champion(asJson(j['lastChampion'])) : null,
      rankingYear = _i(asJson(j['ranking'])['year']),
      currentYear = _i(asJson(j['ranking'])['currentYear']),
      top = asList(asJson(j['ranking'])['top'], RankRow.new);
}

/// Миний дагадаг бөх, өнөөдрийн тэмцээн дэх байдал
class Followed {
  final WrestlerCard wrestler;

  /// live | next | advanced | out, тэмцээнд ороогүй бол null
  final String? state;
  final int round, wins;

  Followed(Json j)
    : wrestler = WrestlerCard(j),
      state = asJson(j['now'])['state'] as String?,
      round = _i(asJson(j['now'])['round']),
      wins = _i(asJson(j['now'])['wins']);
}
