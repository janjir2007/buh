import 'dart:async';

import 'package:buh_app/altan_models.dart';
import 'package:buh_app/screens/altan/altan_screen.dart';
import 'package:buh_app/screens/altan/meeting_screen.dart';
import 'package:buh_app/screens/altan/team_screen.dart';
import 'package:buh_app/screens/fan/wrestler_screen.dart';
import 'package:buh_app/state.dart';
import 'package:buh_app/theme.dart';
import 'package:buh_app/widgets/altan.dart';
import 'package:buh_app/widgets/nav_bar.dart';
import 'package:buh_app/widgets/ui.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart' show RefreshIndicator;

import 'helpers.dart';

// Бүх баг, бөхийн нэр зохиомол
const now = '2027-01-09T06:30:00.000Z';

Json season({String status = 'live', int lineup = 5, int playoff = 2}) => {
  'id': 1,
  'name': 'Туршилтын улирал',
  'status': status,
  'rounds': 7,
  'lineupSize': lineup,
  'squadSize': 8,
  'playoffTeams': playoff,
  'totalBouts': lineup * lineup,
  'winningScore': lineup * lineup ~/ 2 + 1,
};

Json team(int id, String name, {String? short, String letters = 'АБ', String color = '#0E5A75'}) => {
  'id': id,
  'name': name,
  'shortName': short ?? name,
  'letters': letters,
  'color': color,
  'logo': null,
};

final wind = team(1, 'Хөх салхи баг', short: 'Хөх салхи', letters: 'ХС');
final steppe = team(2, 'Алтан тал баг', short: 'Алтан тал', letters: 'АТ', color: '#7A1F3D');
final hill = team(3, 'Ногоон уул', letters: 'НУ', color: '#1B6547');

Json meeting(int id, {Json? home, Json? away, String status = 'live', int? a = 9, int b = 6, int? winner, String stage = 'league', int? round = 2}) => {
  'id': id,
  'stage': stage,
  'round': round,
  'status': status,
  'startsAt': '2027-01-09T06:00:00.000Z',
  'location': 'Туршилтын танхим',
  'home': home ?? wind,
  'away': away ?? steppe,
  if (a != null) ...{'homeScore': a, 'awayScore': b, 'winnerTeamId': winner},
};

Json row(int rank, Json t, {int wins = 1, int losses = 0, int played = 1, bool playoff = false}) => {
  'rank': rank,
  'played': played,
  'wins': wins,
  'losses': losses,
  'boutsWon': wins * 15,
  'playoff': playoff,
  'team': t,
};

final table = [row(1, wind, wins: 2, playoff: true), row(2, steppe, playoff: true), row(3, hill, wins: 0, losses: 3)];

Json cup({Json? s, List<Json> live = const [], List<Json>? rows, List<Json> next = const [], List<Json> results = const []}) => {
  'serverTime': now,
  'season': s ?? season(),
  'live': live,
  'table': rows ?? table,
  'next': next,
  'results': results,
};

Json bout(int id, Json home, Json away, {int? winner, String? at, int round = 2}) => {
  'id': id,
  'round': round,
  'position': 1,
  'status': winner == null ? 'live' : 'done',
  'home': home,
  'away': away,
  'winnerId': winner,
  'startedAt': now,
  'finishedAt': at,
};

Json fighter(Json w, int wins, {bool active = true}) => {...w, 'bouts': 3, 'wins': wins, 'active': active};

Json page({
  String status = 'live',
  int a = 9,
  int b = 6,
  int? winner,
  bool resultOnly = false,
  int done = 15,
  List<Json> live = const [],
  Json? last,
  List<Json>? home,
  List<Json>? away,
  String serverTime = now,
  Json? homeTeam,
  Json? awayTeam,
}) => {
  ...meeting(5, status: status, a: a, b: b, winner: winner, home: homeTeam, away: awayTeam),
  'serverTime': serverTime,
  'resultOnly': resultOnly,
  'winningScore': 13,
  'totalBouts': 25,
  'lineupSize': 5,
  'doneBouts': done,
  'boutRound': 4,
  'boutsLive': live,
  'lastResult': last,
  'homeWrestlers': home ?? [fighter(monhon, 3), fighter(khasbaatar, 2, active: false)],
  'awayWrestlers': away ?? [fighter(burged, 4), fighter(tengis, 0)],
};

Json teamPage({Json? t, Json? standing, Json? live, Json? next, bool full = true, List<Json> results = const []}) => {
  'serverTime': now,
  'season': season(),
  'team': {
    ...(t ?? wind),
    'subtitle': full ? 'Туршилтын хоёр хамт олон' : '',
    'about': full ? 'Энэ бол зохиомол баг.' : '',
    'companies': full
        ? [
            {'name': 'Зохиомол ХХК', 'since': 1999},
            {'name': 'Онгүй ХХК', 'since': null},
          ]
        : <Json>[],
  },
  'standing': standing ?? row(6, wind, wins: 0, losses: 2, played: 2),
  'coaches': full
      ? [
          {'name': 'Д.Дасгалжуулагч', 'title': 'Улсын заан', 'honored': true, 'photo': null},
        ]
      : <Json>[],
  'members': full
      ? [
          {...monhon, 'captain': true},
          {...khasbaatar, 'captain': false},
          {...undrakh, 'captain': false},
        ]
      : <Json>[],
  'live': live,
  'next': next,
  'results': results,
};

Json next({int id = 8}) => {'id': id, 'stage': 'league', 'round': 5, 'startsAt': '2027-01-16T06:00:00.000Z', 'location': 'Танхим', 'opponent': hill};
Json past({int id = 5, bool won = false, String stage = 'league'}) => {
  'id': id,
  'stage': stage,
  'round': stage == 'league' ? 1 : null,
  'date': '2026-12-20',
  'opponent': steppe,
  'score': won ? 15 : 10,
  'opponentScore': won ? 10 : 15,
  'won': won,
};

FakeApi altanApi(Json data) => FakeApi(home())..on('GET /altan', (_) => data);

Finder text(String s) => find.text(s);
final cupTab = find.descendant(of: find.byType(NavBar), matching: find.text('Алтан цом'));

Future<void> openCup(WidgetTester tester, {bool settle = true}) async {
  await tester.tap(cupTab);
  if (settle) {
    await tester.pumpAndSettle();
    return;
  }
  await tester.pump();
  await tester.pump(const Duration(milliseconds: 50));
}

/// Дэлгэц рүү гүйлгээд дарна
Future<void> press(WidgetTester tester, Finder f) async {
  if (f.evaluate().isEmpty) await tester.scrollUntilVisible(f, 150, scrollable: find.byType(Scrollable).last);
  await tester.ensureVisible(f.first);
  await tester.pumpAndSettle();
  await tester.tap(f.first);
  await tester.pumpAndSettle();
}

Future<void> stop(WidgetTester tester) => tester.pumpWidget(const SizedBox());

/// Уулзалтын хуудсыг шууд нээнэ
Future<FakeApi> openMeeting(WidgetTester tester, Json Function() data, {bool motion = false, Size size = const Size(390, 844), double textScale = 1}) async {
  final api = altanApi(cup(live: [meeting(5)]))..on('GET /altan/meetings/5', (_) => data());
  final state = await pumpApp(tester, api, motion: motion, size: size, textScale: textScale);
  state.goTab(AppState.cupTab);
  await tester.pump();
  unawaited(state.navigatorKey.currentState!.push(StillRoute(const MeetingScreen(5))));
  if (motion) {
    await tester.pump(const Duration(milliseconds: 100));
    await tester.pump(const Duration(seconds: 3));
  } else {
    await tester.pumpAndSettle();
  }
  return api;
}

Future<FakeApi> openTeam(WidgetTester tester, Json data, {Size size = const Size(390, 844), double textScale = 1}) async {
  final api = altanApi(cup())
    ..on('GET /altan/teams/1', (_) => data)
    ..on('GET /altan/meetings/5', (_) => page(status: 'done', a: 16, b: 9, winner: 1, done: 25))
    ..on('GET /altan/meetings/8', (_) => page(status: 'scheduled', done: 0, home: [], away: []));
  final state = await pumpApp(tester, api, size: size, textScale: textScale);
  state.goTab(AppState.cupTab);
  await tester.pump();
  unawaited(state.navigatorKey.currentState!.push(StillRoute(TeamScreen(Team(wind)))));
  await tester.pumpAndSettle();
  return api;
}

/// Хөдөлгөөнгүй шилжилт
class StillRoute extends PageRouteBuilder<void> {
  StillRoute(Widget child)
    : super(pageBuilder: (_, _, _) => child, transitionDuration: Duration.zero, reverseTransitionDuration: Duration.zero);
}

void main() {
  group('Алтан цом таб', () {
    testWidgets('таб нээх хүртэл ачаалахгүй; явагдаж байвал 5 секунд, үгүй бол 30 секунд тутам, далд үед огт үгүй', (tester) async {
      var data = cup(live: [meeting(5)]);
      final api = altanApi(data)..on('GET /altan', (_) => data);
      final state = await pumpApp(tester, api);
      await tester.pump(const Duration(seconds: 40));
      expect(api.count('GET /altan'), 0);
      await openCup(tester);
      expect(api.count('GET /altan'), 1);
      await tester.pump(const Duration(seconds: 6));
      expect(api.count('GET /altan'), 2);
      data = cup();
      await tester.pump(const Duration(seconds: 5));
      await tester.pumpAndSettle();
      final quiet = api.count('GET /altan');
      await tester.pump(const Duration(seconds: 25));
      expect(api.count('GET /altan'), quiet);
      await tester.pump(const Duration(seconds: 6));
      expect(api.count('GET /altan'), quiet + 1);
      state.goTab(AppState.homeTab);
      // Таб солигдсоныг эхлээд зурна: pump(хугацаа) нь цагийг зурахаас өмнө урагшлуулдаг
      await tester.pump();
      await tester.pump(const Duration(minutes: 2));
      expect(api.count('GET /altan'), quiet + 1);
      await stop(tester);
    });

    testWidgets('season: null: алдаа биш, дүрэм харагдахгүй', (tester) async {
      await pumpApp(tester, altanApi({'serverTime': now, 'season': null, 'live': <Json>[], 'table': <Json>[], 'next': <Json>[], 'results': <Json>[]}));
      await openCup(tester);
      expect(text('Улирал хараахан эхлээгүй байна'), findsOneWidget);
      expect(text('Алтан цом гэж юу вэ?'), findsNothing);
      expect(text('Удахгүй нээгдэнэ'), findsNothing);
      await stop(tester);
    });

    testWidgets('улирал эхэлсэн ч уулзалтгүй: байрын оронд "–", шигшээгийн зураасгүй', (tester) async {
      await pumpApp(tester, altanApi(cup(rows: [for (final t in [wind, steppe, hill]) row(1, t, wins: 0, played: 0)])));
      await openCup(tester);
      expect(text('–'), findsNWidgets(3));
      expect(text('1'), findsNothing);
      expect(find.textContaining('шигшээд гарна'), findsNothing);
      expect(text('Уулзалт хараахан товлогдоогүй байна'), findsOneWidget);
      expect(text('Одоо болж байна'), findsNothing);
      await stop(tester);
    });

    testWidgets('хүснэгт: серверийн байр (тэнцсэн нь ижил), зураас зөвхөн бүх баг нь тодорхой үед', (tester) async {
      var data = cup(rows: [row(1, wind, wins: 3, playoff: true), row(2, steppe, playoff: true), row(3, hill, wins: 0, played: 0)]);
      final api = altanApi(data)..on('GET /altan', (_) => data);
      await pumpApp(tester, api);
      await openCup(tester);
      expect(text('1'), findsOneWidget);
      expect(text('2'), findsOneWidget);
      expect(text('3'), findsOneWidget);
      expect(text('–'), findsNothing, reason: 'нэг баг ч гэсэн барилдсан бол серверийн байр');
      expect(text('3 хожил'), findsOneWidget);
      final line = text('Дээрх 2 баг шигшээд гарна');
      expect(tester.getCenter(line).dy, inExclusiveRange(tester.getCenter(text('Алтан тал баг')).dy, tester.getCenter(text('Ногоон уул')).dy));

      data = cup(rows: [row(1, wind, wins: 3, playoff: true), row(2, steppe), row(2, hill)]);
      await tester.pump(const Duration(seconds: 31));
      await tester.pumpAndSettle();
      expect(text('2'), findsNWidgets(2));
      expect(line, findsNothing);
      await stop(tester);
    });

    testWidgets('зэрэг хоёр уулзалт: карт бүр өөрийнхөө хуудсыг нээнэ, улаан товч ганц', (tester) async {
      final api = altanApi(cup(live: [meeting(5), meeting(6, home: hill, away: wind, a: 3, b: 13, winner: 1)]))
        ..on('GET /altan/meetings/6', (_) => {...page(), 'id': 6, 'home': hill, 'away': wind});
      await pumpApp(tester, api);
      await openCup(tester);
      expect(find.byType(LiveMeetingCard, skipOffstage: false), findsNWidgets(2));
      final buttons = tester.widgetList<BigButton>(find.descendant(of: find.byType(LiveMeetingCard, skipOffstage: false), matching: find.byType(BigButton, skipOffstage: false), skipOffstage: false)).toList();
      expect([for (final b in buttons) b.color], [C.red, C.white]);
      expect(find.bySemanticsLabel('Хөх салхи баг 9, Алтан тал баг 6'), findsOneWidget);
      await press(tester, text('Барилдааныг үзэх').at(1));
      expect(tester.widget<MeetingScreen>(find.byType(MeetingScreen)).id, 6);
      expect(tester.widget<NavBar>(find.byType(NavBar)).tab, AppState.cupTab);
      await stop(tester);
    });

    testWidgets('дүрмийн бүх тоо улирлаас', (tester) async {
      await pumpApp(tester, altanApi(cup(s: season(lineup: 3))));
      await openCup(tester);
      await press(tester, text('Алтан цом гэж юу вэ?'));
      for (final s in ['Баг бүрээс 3 бөх гарна', 'Нийлээд 6 бөх барилдана.', 'Бөх бүр 3 удаа барилдана', 'Түрүүлж 5 давсан баг хожно', 'Нийт 9 барилдаан болно.']) {
        expect(text(s), findsOneWidget, reason: s);
      }
      await press(tester, text('Ойлголоо'));
      expect(text('Нийт 9 барилдаан болно.'), findsNothing);
      await stop(tester);
    });

    testWidgets('дараагийн уулзалт УБ-ын цагаар, сүүлийн дүн; дарахад уулзалтын хуудас', (tester) async {
      final api = altanApi(
        cup(
          next: [
            {...meeting(8, status: 'scheduled', a: null), 'startsAt': '2027-01-16T17:30:00.000Z'},
          ],
          results: [
            {...meeting(5, status: '', a: 16, b: 9, winner: 1, stage: 'final', round: null), 'date': '2026-12-20'},
          ],
        ),
      )..on('GET /altan/meetings/5', (_) => page(status: 'done', a: 16, b: 9, winner: 1, done: 25));
      await pumpApp(tester, api, size: const Size(390, 1600));
      await openCup(tester);
      expect(text('2-р тойрог, 1-р сарын 17, 01:30 цагт'), findsOneWidget);
      expect(text('Финал, 12-р сарын 20'), findsOneWidget);
      expect(text('16'), findsOneWidget);
      expect(text('9'), findsOneWidget);
      await press(tester, text('Финал, 12-р сарын 20'));
      expect(text('Хөх салхи хожлоо'), findsOneWidget);
      await stop(tester);
    });

    testWidgets('дууссан улирал: эцсийн хүснэгт, түрүүлэгч гэж хэлэхгүй', (tester) async {
      await pumpApp(tester, altanApi(cup(s: season(status: 'finished'))));
      await openCup(tester);
      expect(text('Улирал дууссан'), findsOneWidget);
      expect(text('Багуудын байр'), findsOneWidget);
      expect(find.textContaining('үрүүлсэн'), findsNothing);
      expect(text('Уулзалт хараахан товлогдоогүй байна'), findsNothing);
      await stop(tester);
    });

    testWidgets('ачаалж байна, интернэтгүй, дахин оролдох; тасрахад хуучин мэдээлэл үлдэнэ', (tester) async {
      final api = altanApi(cup(live: [meeting(5)]));
      await pumpApp(tester, api);
      api.offline = true;
      await tester.tap(cupTab);
      await tester.pump();
      expect(text('Ачаалж байна…'), findsOneWidget);
      await tester.pumpAndSettle();
      expect(text('Интернэт алга'), findsOneWidget);
      api.offline = false;
      await press(tester, text('Дахин оролдох'));
      expect(text('Багуудын байр'), findsOneWidget);
      api.offline = true;
      await tester.pump(const Duration(seconds: 6));
      await tester.pumpAndSettle();
      expect(text('Интернэт алга'), findsOneWidget);
      expect(text('Багуудын байр'), findsOneWidget);
      await stop(tester);
    });

    testWidgets('серверийн алдаа: 500', (tester) async {
      await pumpApp(tester, altanApi(cup())..on('GET /altan', (_) => const Reply(500, {'message': 'Алдаа'})));
      await openCup(tester);
      expect(text('Ачаалж чадсангүй'), findsOneWidget);
      await stop(tester);
    });
  });

  group('Уулзалт', () {
    testWidgets('хоёр барилдаан зэрэг; багууд хооронд сэлгэнэ; солигдсон бөх үлдэнэ; тойм 5 секунд тутам', (tester) async {
      final api = await openMeeting(tester, () => page(live: [bout(1, monhon, burged), bout(2, undrakh, tengis)]));
      expect(find.bySemanticsLabel('Хөх салхи баг 9, Алтан тал баг 6'), findsOneWidget);
      expect(text('Түрүүлж 13 давсан баг хожно'), findsOneWidget);
      expect(text('Одоо барилдаж байна'), findsOneWidget);
      expect(text('эсрэг'), findsNWidgets(2));
      await tester.scrollUntilVisible(text('Солигдсон'), 100, scrollable: find.byType(Scrollable).last);
      expect(text('Ж.Хасбаатар'), findsOneWidget);
      expect(tester.widgetList<Avatar>(find.byType(Avatar)).where((a) => a.faded).single.wrestler!.name, 'Ж.Хасбаатар');
      await press(tester, text('6').last);
      expect(text('Ж.Хасбаатар'), findsNothing);
      expect(text('Солигдсон'), findsNothing);
      expect(text('4'), findsOneWidget);
      final asked = api.count('GET /altan/meetings/5');
      await tester.pump(const Duration(seconds: 6));
      expect(api.count('GET /altan/meetings/5'), asked + 1);
      expect(text('4'), findsOneWidget, reason: 'сонгосон баг шинэчлэлтэд солигдохгүй');
      await stop(tester);
    });

    testWidgets('дизайны хэмжээ: баг бүр 104 өргөн; солих товчны хоёр мөр нэрний хажууд оноо', (tester) async {
      await openMeeting(tester, () => page(homeTeam: team(1, 'Цэнхэр уулсын хөндий', letters: 'ЦХ')));
      final tiles = find.descendant(of: find.byType(ScoreBoard), matching: find.byType(TeamTile));
      expect(tester.getCenter(tiles.first).dx, 72);
      expect(tester.getCenter(tiles.last).dx, 318);
      final name = tester.getRect(find.descendant(of: find.byType(Tap), matching: text('Цэнхэр уулсын хөндий')).last);
      final score = tester.getRect(find.descendant(of: find.byType(Tap), matching: text('9')).last);
      expect(score.left - name.right, closeTo(8, 1));
      await stop(tester);
    });

    testWidgets('багийн нэр дарахад багийн хуудас, бөх дарахад бөхийн хуудас', (tester) async {
      final api = await openMeeting(tester, () => page(live: [bout(1, monhon, burged)]));
      api.on('GET /altan/teams/2', (_) => {...teamPage(t: steppe), 'live': null});
      await press(tester, text('Алтан тал'));
      expect(tester.widget<TeamScreen>(find.byType(TeamScreen)).team.id, 2);
      await tester.tap(find.bySemanticsLabel('Буцах').last);
      await tester.pumpAndSettle();
      await press(tester, text('С.Бүргэдхүү'));
      expect(tester.widget<WrestlerScreen>(find.byType(WrestlerScreen)).card.id, 2);
      await stop(tester);
    });

    testWidgets('хожигч тодорсон ч үргэлжилнэ; бүх 25 дууссан', (tester) async {
      var data = page(a: 13, winner: 1, done: 19, last: bout(1, monhon, burged, winner: 1, at: '2027-01-09T06:00:00.000Z'));
      await openMeeting(tester, () => data);
      expect(text('Хөх салхи хожлоо. Үлдсэн барилдаан үргэлжилнэ.'), findsOneWidget);
      expect(text('Сүүлийн барилдаан'), findsOneWidget);
      data = {...data, 'homeScore': 16, 'awayScore': 9, 'doneBouts': 25};
      await tester.pump(const Duration(seconds: 6));
      await tester.pumpAndSettle();
      expect(text('Бүх барилдаан дууслаа'), findsOneWidget);
      expect(text('Хөх салхи хожлоо'), findsOneWidget);
      data = {...data, 'status': 'done'};
      await tester.pump(const Duration(seconds: 6));
      await tester.pumpAndSettle();
      expect(text('Бүх барилдаан дууслаа'), findsNothing);
      expect(text('Хэн хэдийг давсан бэ?'), findsOneWidget);
      await stop(tester);
    });

    testWidgets('товлосон: цаг нь, 0:0 биш; эхэлмэгц өөрөө солигдоно, дүнгүй бол завсрын бичиг', (tester) async {
      var data = page(status: 'scheduled', a: 0, b: 0, done: 0, home: [], away: []);
      await openMeeting(tester, () => data);
      expect(text('14:00'), findsOneWidget);
      expect(text('2-р тойрог, 1-р сарын 9, Туршилтын танхим'), findsOneWidget);
      expect(text('Уулзалт хараахан эхлээгүй байна'), findsOneWidget);
      expect(text('0'), findsNothing);
      expect(text('Хэн хэдийг давсан бэ?'), findsNothing);
      data = page(a: 0, b: 0, done: 0, home: [fighter(monhon, 0)], away: [fighter(burged, 0)]);
      await tester.pump(const Duration(seconds: 31));
      await tester.pumpAndSettle();
      expect(text('14:00'), findsNothing);
      expect(text('Эхний барилдаан удахгүй эхэлнэ'), findsOneWidget);
      await stop(tester);
    });

    testWidgets('зөвхөн эцсийн оноотой: бөхийн жагсаалтгүй', (tester) async {
      await openMeeting(tester, () => page(status: 'done', a: 17, b: 8, winner: 1, resultOnly: true, done: 0, home: [], away: []));
      expect(text('17'), findsOneWidget);
      expect(text('8'), findsOneWidget);
      expect(text('Зөвхөн эцсийн оноо бүртгэгдсэн'), findsOneWidget);
      expect(text('Хэн хэдийг давсан бэ?'), findsNothing);
      await stop(tester);
    });

    testWidgets('цуцалсан: оноогүй', (tester) async {
      await openMeeting(tester, () => page(status: 'cancelled', a: 0, b: 0, done: 0, home: [], away: []));
      expect(text('Уулзалт цуцлагдсан'), findsOneWidget);
      expect(text('Цуцлагдсан'), findsOneWidget);
      expect(text('0'), findsNothing);
      await stop(tester);
    });

    testWidgets('404, интернэтгүй, тасрахад хуучин нь үлдэнэ', (tester) async {
      final api = altanApi(cup())..on('GET /altan/meetings/5', (_) => const Reply(404, {'message': 'Уулзалт олдсонгүй.'}));
      final state = await pumpApp(tester, api);
      unawaited(state.navigatorKey.currentState!.push(StillRoute(const MeetingScreen(5))));
      await tester.pumpAndSettle();
      expect(text('Уулзалт олдсонгүй.'), findsOneWidget);
      expect(find.bySemanticsLabel('Буцах'), findsOneWidget);
      api.on('GET /altan/meetings/5', (_) => page());
      await press(tester, text('Дахин оролдох'));
      expect(text('Хэн хэдийг давсан бэ?'), findsOneWidget);
      api.offline = true;
      await tester.pump(const Duration(seconds: 6));
      await tester.pumpAndSettle();
      expect(text('Интернэт алга'), findsOneWidget);
      expect(text('Хэн хэдийг давсан бэ?'), findsOneWidget);
      await stop(tester);
    });
  });

  group('"Давлаа!"', () {
    const t1 = '2027-01-09T06:29:50.000Z', t2 = '2027-01-09T06:30:10.000Z', t3 = '2027-01-09T06:30:30.000Z';
    final first = bout(1, monhon, burged, winner: 1, at: t1);
    MeetingPage at(String time, Json? last) => MeetingPage(page(serverTime: time, last: last));
    final second = bout(2, undrakh, tengis, winner: 5, at: t2);

    test('нээхээс өмнөх дүн, давтсан хариу, буцаасны дараах хуучин дүн үгүй; дахин оруулсан нь нэг удаа', () {
      final r = NewResult();
      expect(r.read(at(now, first)), isNull);
      expect(r.read(at(now, first)), isNull);
      expect(r.read(at(t2, second))!.id, 2);
      expect(r.read(at(t2, second)), isNull);
      expect(r.read(at(t2, first)), isNull, reason: 'буцаасан: өмнөх нь эргэж гарав');
      expect(r.read(at(t3, bout(2, undrakh, tengis, winner: 4, at: t3)))!.winner!.id, 4);
      expect(r.read(at(t3, bout(2, undrakh, tengis, winner: 4, at: t3))), isNull);
    });

    test('дүнгүй нээсэн бол эхний дүн нь шинэ; удаан тасраад сэргэхэд хуучин', () {
      final r = NewResult();
      expect(r.read(at(now, null)), isNull);
      expect(r.read(at(t2, second))!.id, 2);
      final late = NewResult()..read(at(now, null));
      expect(late.read(at('2027-01-09T06:40:00.000Z', second)), isNull);
      expect(late.read(at('2027-01-09T06:40:00.000Z', second)), isNull);
    });

    testWidgets('шинэ дүн нэг удаа гарч, 5 секундын дараа одоогийн барилдаан руу; багтай, гүйлгэхэд дахихгүй', (tester) async {
      var data = page(live: [bout(2, undrakh, tengis)], last: first);
      await openMeeting(tester, () => data, motion: true);
      final said = text('Тэнгисболд давлаа!');
      expect(find.textContaining('давлаа!'), findsNothing);
      final score = find.descendant(of: find.byType(ScoreBoard), matching: text('7'));

      data = page(live: [bout(3, monhon, tengis)], last: second, b: 7, done: 16, serverTime: t2);
      for (var i = 0; i < 60 && said.evaluate().isEmpty; i++) {
        await tester.pump(const Duration(milliseconds: 100));
      }
      await tester.pump(const Duration(milliseconds: 20));
      expect(said, findsOneWidget);
      // Оноо дээрээс бууж ирнэ
      final from = tester.getCenter(score).dy;
      await tester.pump(const Duration(seconds: 1));
      final rest = tester.getCenter(score);
      expect(from, lessThan(rest.dy - 5));
      await tester.pump(const Duration(seconds: 3));
      expect(said, findsOneWidget);
      await tester.pump(const Duration(milliseconds: 1200));
      expect(said, findsNothing);
      expect(text('Одоо барилдаж байна'), findsOneWidget);

      // Шинэчлэлт, баг солих, гүйлгэх
      final scroll = tester.state<ScrollableState>(find.byType(Scrollable).last).position;
      for (var i = 0; i < 12; i++) {
        if (i == 3) await tester.tap(find.descendant(of: find.byType(Tap), matching: text('7')).last);
        if (i == 5) scroll.jumpTo(scroll.maxScrollExtent);
        if (i == 7) scroll.jumpTo(0);
        await tester.pump(const Duration(seconds: 1));
        expect(said, findsNothing);
      }
      expect(tester.getCenter(score), rest);
      await stop(tester);
    });

    testWidgets('дүнг буцаавал шууд алга болно; Reduce motion-д ч бичиг нь гарна', (tester) async {
      var data = page(live: [bout(2, undrakh, tengis)], last: first);
      await openMeeting(tester, () => data);
      data = page(last: second, b: 7, serverTime: t2);
      await tester.pump(const Duration(seconds: 5));
      await tester.pump();
      expect(text('Тэнгисболд давлаа!'), findsOneWidget);
      expect(tester.binding.transientCallbackCount, 0);
      // Буцаалтын хариу 5 секундээс өмнө: доош татаж шинэчлэв
      data = page(live: [bout(2, undrakh, tengis)], last: first, serverTime: t2);
      final refresh = tester.widget<RefreshIndicator>(find.byType(RefreshIndicator).last).onRefresh();
      await tester.pump();
      await refresh;
      await tester.pump();
      expect(find.textContaining('давлаа!'), findsNothing);
      await stop(tester);
    });
  });

  group('Багийн хуудас', () {
    testWidgets('бүх хэсэг; 0 хожлыг "–"; дүн, дараагийн барилдаан уулзалтын хуудас нээнэ', (tester) async {
      await openTeam(tester, teamPage(next: next(), results: [past(), past(id: 6, won: true, stage: 'final')]), size: const Size(390, 2000));
      for (final s in [
        'Туршилтын хоёр хамт олон', '6', '–', '2', 'Дараагийн барилдаан', '1-р сарын 16, 14:00 цагт', 'Компанийн тухай', 'Зохиомол ХХК байгуулагдсан', //
        '1999 он', 'Онгүй ХХК', 'Д.Дасгалжуулагч', 'Гавьяат дасгалжуулагч', 'Ахлагч', 'Энэ улирлын дүн', '10:15', 'Хожигдсон', '15:10', 'Хожсон', 'Финал, 12-р сарын 20',
      ]) {
        expect(text(s), findsOneWidget, reason: s);
      }
      await press(tester, text('10:15'));
      expect(tester.widget<MeetingScreen>(find.byType(MeetingScreen)).id, 5);
      await tester.tap(find.bySemanticsLabel('Буцах').last);
      await tester.pumpAndSettle();
      await press(tester, text('1-р сарын 16, 14:00 цагт'));
      expect(tester.widget<MeetingScreen>(find.byType(MeetingScreen)).id, 8);
      await tester.tap(find.bySemanticsLabel('Буцах').last);
      await tester.pumpAndSettle();
      await press(tester, text('Ж.Хасбаатар'));
      expect(find.byType(WrestlerScreen), findsOneWidget);
      await stop(tester);
    });

    testWidgets('мэдээлэлгүй хэсэг харагдахгүй; хэн ч барилдаагүй бол байр "–"', (tester) async {
      await openTeam(tester, teamPage(full: false, standing: row(1, wind, wins: 0, played: 0)));
      expect(text('–'), findsNWidgets(3));
      for (final s in ['Дараагийн барилдаан', 'Компанийн тухай', 'Багийн тухай', 'Дасгалжуулагч', 'Багийн бөхчүүд', 'Энэ улирлын дүн']) {
        expect(text(s), findsNothing, reason: s);
      }
      await stop(tester);
    });

    testWidgets('явагдаж байвал дараагийнхын оронд амьд оноо, 5 секунд тутам', (tester) async {
      final api = await openTeam(tester, teamPage(live: meeting(5), next: next()));
      expect(text('Одоо болж байна'), findsOneWidget);
      expect(text('Дараагийн барилдаан'), findsNothing);
      await tester.pump(const Duration(seconds: 6));
      expect(api.count('GET /altan/teams/1'), 2);
      await press(tester, text('Барилдааныг үзэх'));
      expect(find.byType(MeetingScreen), findsOneWidget);
      await stop(tester);
    });

    testWidgets('404: баг олдсонгүй, нэр нь толгойд хэвээр', (tester) async {
      final api = altanApi(cup())..on('GET /altan/teams/1', (_) => const Reply(404, {'message': 'Баг олдсонгүй.'}));
      await pumpApp(tester, api);
      await openCup(tester);
      await press(tester, text('Хөх салхи баг'));
      expect(text('Баг олдсонгүй.'), findsOneWidget);
      expect(find.descendant(of: find.byType(TeamScreen), matching: text('Хөх салхи баг')), findsOneWidget);
      await stop(tester);
    });
  });

  group('Өнгө, урт нэр, том үсэг', () {
    test('ямар ч өнгөн дээр бичвэр уншигдана', () {
      for (var r = 0; r < 256; r += 15) {
        for (var g = 0; g < 256; g += 15) {
          for (var b = 0; b < 256; b += 15) {
            final hex = '#${[r, g, b].map((v) => v.toRadixString(16).padLeft(2, '0')).join()}';
            final c = TeamColor(hex);
            expect(TeamColor.contrast(c.color, c.on), greaterThanOrEqualTo(4), reason: hex);
            expect(TeamColor.contrast(const Color(0xFFFFFFFF), c.solid), greaterThanOrEqualTo(4.5), reason: hex);
          }
        }
      }
      expect(TeamColor('алдаа').color, C.blue);
      expect((TeamColor('#FFE9A0').on, TeamColor('#7A1F3D').on), (C.ink, C.white));
    });

    test('нэр, шат', () {
      expect((givenName('Б.Бямба-Отгон'), givenName('Нэргүй')), ('Бямба-Отгон', 'Нэргүй'));
      expect((stageText('final', null), stageText('semifinal', null), stageText('league', 3)), ('Финал', 'Хагас шигшээ', '3-р тойрог'));
    });

    final long = team(1, 'Баянхонгорчуудын нэгдсэн спортын холбооны баг', short: 'Баянхонгорчуудын нэгдсэн', letters: 'ЩЖ', color: '#FFE9A0');
    final other = team(2, 'Өвөрхангайчуудын залуучуудын дэвжээ', letters: 'ШЮ');
    for (final (size, scale) in [(const Size(320, 640), 1.0), (const Size(320, 640), 2.0), (const Size(390, 844), 1.6)]) {
      testWidgets('${size.width.toInt()} өргөн, үсэг $scale дахин: юу ч халихгүй', (tester) async {
        // Халивал тест өөрөө унана (overflow exception)
        Future<void> scrollAll() async {
          final p = tester.state<ScrollableState>(find.byType(Scrollable).last).position;
          for (var y = 0.0; y < p.maxScrollExtent; y += 300) {
            p.jumpTo(y);
            await tester.pumpAndSettle();
          }
          expect(tester.takeException(), isNull);
        }

        final m = meeting(5, home: long, away: other, a: 12, b: 11);
        final api = altanApi(
          cup(
            live: [m],
            rows: [row(1, long, wins: 12, playoff: true), row(2, other, wins: 10, playoff: true), row(3, hill, wins: 0)],
            next: [meeting(8, home: long, away: other, a: null, status: 'scheduled')],
            results: [
              {...m, 'winnerTeamId': 1, 'date': '2026-12-20', 'stage': 'third', 'round': null},
            ],
          ),
        );
        api.on(
          'GET /altan/meetings/5',
          (_) => page(
            homeTeam: long,
            awayTeam: other,
            a: 12,
            b: 11,
            live: [bout(1, monhon, burged), bout(2, card(9, 'Г.Баянмөнхбаатарсайхан'), tengis)],
            home: [fighter(card(9, 'Г.Баянмөнхбаатарсайхан'), 5, active: false), fighter(monhon, 5)],
          ),
        );
        api.on('GET /altan/teams/1', (_) => teamPage(t: long, next: next(), results: [past()]));
        final state = await pumpApp(tester, api, size: size, textScale: scale);
        await openCup(tester);
        expect(find.byType(AltanScreen), findsOneWidget);
        await scrollAll();
        for (final screen in [const MeetingScreen(5), TeamScreen(Team(long))]) {
          unawaited(state.navigatorKey.currentState!.push(StillRoute(screen)));
          await tester.pumpAndSettle();
          await scrollAll();
        }
        await stop(tester);
      });
    }
  });
}
