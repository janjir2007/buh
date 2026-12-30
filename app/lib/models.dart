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

  /// sum | aimag | uls, цолгүй бол хоосон
  final String level;
  final String? photo;

  WrestlerCard(Json j)
    : id = _i(j['id']),
      name = _s(j['name']),
      title = _s(asJson(j['title'])['name']),
      level = _s(asJson(j['title'])['level']),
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

/// Чансааны нэг мөрийн онооны түүх
typedef PointItem = ({String date, String tournament, int points});
PointItem pointItem(Json j) => (date: _s(j['date']), tournament: _s(j['tournament']), points: _i(j['points']));

/// Онооны дүрэм: давсан даваа → нийт оноо. Тооцоог backend хийсэн, апп зөвхөн харуулна.
class PointRule {
  final int id;
  final String name;
  final Map<int, int> _totals;
  PointRule(Json j)
    : id = _i(j['id']),
      name = _s(j['name']),
      _totals = {
        for (final e in asJson(j['totalByRoundsWon']).entries)
          if (int.tryParse(e.key) != null) int.parse(e.key): _i(e.value),
      };

  int get maxRounds => _totals.keys.fold(1, (a, b) => a > b ? a : b);
  int total(int rounds) => _totals[rounds] ?? 0;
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

  /// live | next | advanced | out | champion, тэмцээнд ороогүй бол null
  final String? state;
  final int round, wins;

  /// [wins] бүгд өнөөдрийнх
  final bool onlyToday;

  /// Явагдаж буй (өнөөдөр дууссан) тэмцээний ялалтууд, эрт нь эхэндээ (чөлөөтэй давсан орохгүй)
  final List<Win> recentWins;

  /// Дөнгөж дагасан: байдал нь дараагийн ачаалалд ирнэ
  Followed.now(this.wrestler) : state = null, round = 0, wins = 0, onlyToday = true, recentWins = const [];

  Followed(Json j)
    : wrestler = WrestlerCard(j),
      state = asJson(j['now'])['state'] as String?,
      round = _i(asJson(j['now'])['round']),
      wins = _i(asJson(j['now'])['wins']),
      onlyToday = asJson(j['now'])['onlyToday'] != false,
      recentWins = asList(j['wins'], Win.new);
}

/// Дагасан бөхийн нэг ялалт
class Win {
  final int matchId, round;

  /// Хэд дэх ялалт: [onlyToday] бол өнөөдрийн, үгүй бол энэ тэмцээний
  final int count;
  final bool onlyToday;

  /// Финалд ялсан = тэмцээнд түрүүлсэн
  final bool last;
  final DateTime? finishedAt;

  Win(Json j)
    : matchId = _i(j['matchId']),
      round = _i(j['round']),
      count = _i(j['count']),
      onlyToday = j['onlyToday'] != false,
      last = j['final'] == true,
      finishedAt = DateTime.tryParse(_s(j['finishedAt']));
}

/// Нэвтэрсэн хэрэглэгч: GET /me
class Me {
  final String name;
  final bool hasPassword;

  /// Баталгаажсан бөх бол өөрийнх нь бүртгэл
  final WrestlerCard? wrestler;

  /// Сүүлийн "Би бөх" хүсэлт: pending | approved | rejected, илгээгээгүй бол хоосон
  final String requestStatus, requestReason;

  Me(Json j)
    : name = _s(j['name']),
      hasPassword = j['hasPassword'] == true,
      wrestler = WrestlerCard.orNull(j['wrestler']),
      requestStatus = _s(asJson(j['roleRequest'])['status']),
      requestReason = _s(asJson(j['roleRequest'])['reason']);
}

/// Бөхийн хуудас: GET /wrestlers/:id
class WrestlerPage {
  final WrestlerCard card;
  final String sum, club, committee, lastDate;
  final int? birthYear, age, height, weight;

  /// Дүнтэй сүүлийн жил
  final int seasonYear, bouts, wins, losses;
  final List<Naadam> naadam;
  final List<({int year, String title})> titles;

  /// Явагдаж буй тэмцээнд ялсан бөхчүүд. [onlyToday]: бүгд өнөөдрийнх.
  final List<({int round, WrestlerCard opponent})> beatenToday;
  final bool onlyToday;

  /// Явагдаж буй тэмцээнд орсон
  final bool inLive;

  WrestlerPage(Json j)
    : card = WrestlerCard(j),
      sum = _s(j['sum']),
      club = _s(j['club']),
      committee = _s(j['sportsCommittee']),
      lastDate = _s(j['lastDate']),
      birthYear = j['birthYear'] as int?,
      age = j['age'] as int?,
      height = (j['height'] as num?)?.round(),
      weight = (j['weight'] as num?)?.round(),
      seasonYear = _i(asJson(j['season'])['year']),
      bouts = _i(asJson(j['season'])['bouts']),
      wins = _i(asJson(j['season'])['wins']),
      losses = _i(asJson(j['season'])['losses']),
      naadam = asList(j['naadam'], Naadam.new),
      titles = asList(j['titles'], (t) => (year: _i(t['year']), title: _s(asJson(t['title'])['name']))),
      beatenToday = asList(j['beatenToday'], (b) => (round: _i(b['round']), opponent: WrestlerCard(asJson(b['opponent'])))),
      onlyToday = j['onlyToday'] != false,
      inLive = j['now'] is Map;
}

class Naadam {
  final int year, rounds;

  /// Тэр жил хүртсэн улсын цол
  final String? title;
  Naadam(Json j) : year = _i(j['year']), rounds = _i(j['rounds']), title = asJson(j['title'])['name'] as String?;
}

/// Бөхийн өөрийнх нь нүүр: GET /bukh/home
class BukhHome {
  /// normal | match_day | won | out
  final String state;
  final WrestlerCard wrestler;
  final String? cutout;
  final List<({int round, WrestlerCard opponent, bool won})> beatenToday, recent;

  // Тэмцээний өдөр
  final String tournament;
  final int round, ahead;
  final int? matchId, nextRound;
  final bool fighting, ready, champion;

  /// [beatenToday] бүгд өнөөдрийнх (үгүй бол "Энэ тэмцээнд")
  final bool onlyToday;
  final WrestlerCard? opponent, beaten;
  final String? opponentCutout;
  final List<MatchInfo> now;

  // Энгийн өдөр
  final int currentYear, rankYear, seasonYear, wins, losses;
  final int? rank;
  final NextTournament? next;
  final NextTitle? nextTitle;

  bool get playing => state == 'match_day' || state == 'won';

  BukhHome(Json j)
    : state = _s(j['state']),
      wrestler = WrestlerCard(asJson(j['wrestler'])),
      cutout = asJson(j['wrestler'])['cutout'] as String?,
      beatenToday = asList(j['beatenToday'], _bout).reversed.toList(),
      recent = asList(j['recent'], _bout),
      tournament = _s(asJson(j['tournament'])['name']),
      round = _i(j['round']),
      ahead = _i(j['ahead']),
      matchId = asJson(j['match'])['id'] as int?,
      nextRound = j['nextRound'] as int?,
      fighting = asJson(j['match'])['status'] == 'live',
      ready = j['readyAt'] != null,
      champion = j['champion'] == true,
      onlyToday = j['onlyToday'] != false,
      opponent = WrestlerCard.orNull(asJson(j['match'])['opponent']),
      opponentCutout = asJson(asJson(j['match'])['opponent'])['cutout'] as String?,
      beaten = WrestlerCard.orNull(j['beaten']),
      now = asList(j['now'], MatchInfo.new),
      currentYear = _i(j['currentYear']),
      rankYear = _i(asJson(j['rank'])['year']),
      rank = asJson(j['rank'])['rank'] as int?,
      seasonYear = _i(asJson(j['season'])['year']),
      wins = _i(asJson(j['season'])['wins']),
      losses = _i(asJson(j['season'])['losses']),
      next = j['nextTournament'] is Map ? NextTournament(asJson(j['nextTournament'])) : null,
      nextTitle = j['nextTitle'] is Map ? NextTitle(asJson(j['nextTitle'])) : null;

  static ({int round, WrestlerCard opponent, bool won}) _bout(Json j) =>
      (round: _i(j['round']), opponent: WrestlerCard(asJson(j['opponent'])), won: j['won'] == true);
}

/// Удахгүй болох тэмцээн, миний бүртгэлтэй хамт
class NextTournament extends Tournament {
  final String location, registrationOpensAt;

  /// open | opens_later | closed
  final String registration;

  /// pending | approved | rejected | withdrawn, илгээгээгүй бол хоосон
  final String entry, entryReason;

  /// Оноолт хүртэл бүртгэлээ өөрөө болино
  final bool canCancel;

  /// Зөвшөөрсөн бөх, нийт суудал
  final int registered, size;
  bool get full => size > 0 && registered >= size;

  NextTournament(super.j)
    : location = _s(j['location']),
      registration = _s(j['registration']),
      registrationOpensAt = _s(j['registrationOpensAt']),
      entry = _s(asJson(j['entry'])['status']),
      entryReason = _s(asJson(j['entry'])['reason']),
      canCancel = asJson(j['entry'])['canCancel'] == true,
      registered = _i(j['registered']),
      size = _i(j['size']);
}

class NextTitle {
  final String name, requirement;
  final int rounds, best;
  NextTitle(Json j) : name = _s(j['name']), requirement = _s(j['requirement']), rounds = _i(j['naadamRounds']), best = _i(j['bestNaadamRounds']);
}

/// Засах хүсэлт. Утга үргэлж текст.
class ProfileChange {
  final int id;
  final String field, value, reason;
  ProfileChange(Json j) : id = _i(j['id']), field = _s(j['field']), value = _s(j['newValue']), reason = _s(j['reason']);
}

/// Миний мэдээлэл: GET /bukh/profile
class BukhProfile {
  final WrestlerCard card;

  /// weight, height, aimag, sum, club, phone. Мэдэгдэхгүй бол хоосон.
  final Map<String, String> values;
  final Map<String, ProfileChange> pending, rejected;
  final bool hasPassword;

  /// Нэвтрэх дугаар нь саяхан солигдсон
  final bool phoneChanged;

  BukhProfile(Json j)
    : card = WrestlerCard(j),
      values = {
        for (final f in const ['aimag', 'sum', 'club', 'phone']) f: _s(j[f]),
        for (final f in const ['weight', 'height']) f: j[f] is num ? '${_i(j[f])}' : '',
      },
      pending = _changes(j['pending']),
      rejected = _changes(j['rejected']),
      hasPassword = j['hasPassword'] == true,
      phoneChanged = j['phoneChangedAt'] != null;

  static Map<String, ProfileChange> _changes(Object? v) => {for (final c in asList(v, ProfileChange.new)) c.field: c};
}

/// Миний амжилт: GET /bukh/record
class BukhRecord {
  final int currentYear, rankYear, total, seasonYear, wins, losses;
  final int? rank;

  /// [rankYear]-ийн оноо, эрт нь эхэндээ
  final List<PointItem> points;
  final List<({int year, String title})> titles;

  /// Шийдэгдээгүй, саяхан татгалзсан цолны хүсэлт
  final List<({int year, String title, bool pending, String reason})> requests;

  BukhRecord(Json j)
    : currentYear = _i(j['currentYear']),
      rankYear = _i(asJson(j['rank'])['year']),
      rank = asJson(j['rank'])['rank'] as int?,
      total = _i(asJson(j['rank'])['total']),
      seasonYear = _i(asJson(j['season'])['year']),
      wins = _i(asJson(j['season'])['wins']),
      losses = _i(asJson(j['season'])['losses']),
      points = asList(j['points'], pointItem),
      titles = asList(j['titles'], (t) => (year: _i(t['year']), title: _s(asJson(t['title'])['name']))),
      requests = asList(
        j['requests'],
        (r) => (year: _i(r['year']), title: _s(asJson(r['title'])['name']), pending: r['status'] == 'pending', reason: _s(r['reason'])),
      );
}
