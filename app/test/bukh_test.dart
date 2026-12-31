import 'dart:async';

import 'package:buh_app/api.dart';
import 'package:buh_app/labels.dart';
import 'package:buh_app/screens/bukh/shell.dart';
import 'package:buh_app/screens/fan/winner_screen.dart';
import 'package:buh_app/screens/fan/wrestler_screen.dart';
import 'package:buh_app/screens/shell.dart';
import 'package:buh_app/state.dart';
import 'package:buh_app/widgets/ui.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';

import 'helpers.dart';
import 'login_test.dart' show accountApi, body, field, person, stop, tap;

const cup = 'Тэнгэрийн цом 2026';
const sending = 'Илгээж байна…', arrived = 'Таныг бэлэн гэж мэдлээ', arrive = 'Би танхимд ирлээ';

Json beaten(Json w, int round) => {'id': 90 + round, 'round': round, 'opponent': w, 'won': true};
final three = [beaten(chuluun, 3), beaten(burged, 2), beaten(monhon, 1)];

Json day(String state, [Json extra = const {}]) => {
  'wrestler': khasbaatar,
  'state': state,
  'tournament': tournament(name: cup),
  'beatenToday': three,
  ...extra,
};
Json matchDay({int id = 11, Json? opponent, int round = 4, int ahead = 0, String status = 'pending', bool ready = false, List<Json>? now}) =>
    day('match_day', {
      'round': round,
      'match': {'id': id, 'status': status, 'startedAt': null, 'opponent': opponent ?? undrakh},
      'readyAt': ready ? '2026-12-28T04:00:00Z' : null,
      'now': now ?? [onNow],
      'ahead': ahead,
    });
Json won({bool champion = false, Object? over = const {}}) =>
    day('won', {'champion': champion, 'round': champion ? 6 : 4, 'nextRound': champion ? null : 5, 'beaten': over == null ? null : undrakh});
Json normal({Object? entry, String registration = 'open', Json extra = const {}}) => {
  'wrestler': khasbaatar,
  'state': 'normal',
  'currentYear': 2026,
  'rank': {'year': 2026, 'rank': 6, 'total': 1700},
  'season': {'year': 2026, 'bouts': 54, 'wins': 38, 'losses': 16},
  'nextTournament': {...winterCup, 'location': 'Бөхийн өргөө', 'registration': registration, 'registrationOpensAt': '2027-01-02', 'entry': entry},
  'nextTitle': {'id': 2, 'name': 'Улсын начин', 'requirement': 'Улсын наадамд 5 давна', 'naadamRounds': 5, 'bestNaadamRounds': 3},
  'recent': [
    {'id': 1, 'round': 5, 'opponent': burged, 'won': false},
    {'id': 2, 'round': 4, 'opponent': undrakh, 'won': true},
  ],
  ...extra,
};

/// Тестийн дундуур өөрчилж болох бөхийн сервер
class Bukh {
  Json view;
  Json? me = khasbaatar;
  String request = 'approved';
  final FakeApi api = accountApi();
  Bukh(this.view) {
    api.on(
      'GET /me',
      (_) => {
        ...person,
        'wrestler': me,
        'roleRequest': {'status': request, 'reason': ''},
      },
    );
    api.on('GET /bukh/home', (_) => me == null ? const Reply(403, {'message': 'Энэ хэсэг зөвхөн баталгаажсан бөхөд нээлттэй.'}) : view);
    api.on(
      'GET /wrestlers/4',
      (_) => {
        ...undrakh,
        'season': {'year': 2026, 'bouts': 0, 'wins': 0, 'losses': 0},
      },
    );
  }
}

final section = find.byType(BukhShell), fan = find.byType(Shell);

Future<AppState> open(WidgetTester tester, Bukh b, {Size size = const Size(390, 844), double textScale = 1, bool known = true, bool settle = true}) =>
    pumpApp(tester, b.api, token: 't', wrestlerId: known ? 3 : null, size: size, textScale: textScale, settle: settle);

Future<void> later(WidgetTester tester, int seconds) async {
  await tester.pump(Duration(seconds: seconds));
  await tester.pumpAndSettle();
}

Future<void> lifecycle(WidgetTester tester, List<AppLifecycleState> states) async {
  for (final s in states) {
    tester.binding.handleAppLifecycleStateChanged(s);
  }
}

Future<String?> saved() => const FlutterSecureStorage().read(key: ApiClient.wrestlerKey);

void main() {
  group('төлөв', () {
    testWidgets('энгийн өдөр: байр, тэмцээн, жил, дараагийн цол, сүүлийн барилдаан', (tester) async {
      await open(tester, Bukh(normal()));
      expect(section, findsOneWidget);
      for (final t in ['Чансаанд', '6', 'Ж.Хасбаатар', 'Улсын начин, Баянхонгор', '12', 'Өвлийн баярын барилдаан', 'Бүртгүүлэх']) {
        expect(find.text(t), findsOneWidget, reason: t);
      }
      await tester.scrollUntilVisible(find.text('Ялагдсан'), 200, scrollable: find.byType(Scrollable).first);
      for (final t in ['Энэ жил', '38', '16', 'Дараагийн цол: Улсын начин', 'Таны хамгийн сайн амжилт: 3 даваа', 'Ялсан']) {
        expect(find.text(t, skipOffstage: false), findsOneWidget, reason: t);
      }
      await stop(tester);
    });

    testWidgets('шинэ жилд хуучин оны байр, дүнг он дээр нь хэлнэ; байргүй, тэмцээнгүй, цолгүй ч зурагдана', (tester) async {
      final b = Bukh(normal(extra: {'currentYear': 2027}));
      await open(tester, b);
      expect(find.text('2026 оны чансаанд'), findsOneWidget);
      expect(find.text('2026 он', skipOffstage: false), findsOneWidget);
      expect(find.text('Энэ жил', skipOffstage: false), findsNothing);
      await stop(tester);
      final empty = Bukh({
        'wrestler': card(3, 'Ж.Хасбаатар'),
        'state': 'normal',
        'currentYear': 2027,
        'rank': {'year': 2026, 'rank': null, 'total': 0},
      });
      await open(tester, empty);
      expect(find.text('Ж.Хасбаатар'), findsOneWidget);
      expect(find.textContaining('Чансаанд'), findsNothing);
      expect(tester.takeException(), isNull);
      await stop(tester);
    });

    testWidgets('тэмцээний өдөр: дараагийнх нь та, өмнө нь хэд, барилдаж байна', (tester) async {
      final b = Bukh(matchDay());
      await open(tester, b);
      for (final t in [
        '$cup, 4-р даваа',
        'Дараагийнх нь та',
        'О.Ундрахбилэг',
        arrive,
        'Энэ барилдаан дуусмагц таны ээлж.',
        'Өнөөдөр 3 бөхийг ялсан',
      ]) {
        expect(find.text(t, skipOffstage: false), findsOneWidget, reason: t);
      }
      await tap(tester, 'Өрсөлдөгчөө судлах');
      expect(find.byType(WrestlerScreen), findsOneWidget);
      expect(find.text('Барилдаан'), findsNothing, reason: 'доод цэс нь бөхийнх хэвээр');
      await tester.tap(find.text('Нүүр'));
      await tester.pumpAndSettle();
      expect(find.byType(WrestlerScreen), findsNothing);
      b.view = matchDay(ahead: 2);
      await later(tester, 6);
      expect(find.text('Таны өмнө 2 барилдаан'), findsOneWidget);
      expect(find.text('Энэ барилдаан дуусмагц таны ээлж.', skipOffstage: false), findsNothing);
      b.view = matchDay(status: 'live', now: []);
      await later(tester, 6);
      expect(find.text('Та барилдаж байна'), findsOneWidget);
      expect(find.text(arrive), findsNothing);
      await stop(tester);
    });

    testWidgets('ялсан: дараагийн даваа, өрсөлдөгч; чөлөөтэй давсан; түрүүлсэн', (tester) async {
      final b = Bukh(won());
      await open(tester, b);
      for (final t in ['Та яллаа!', '5-р даваанд гарлаа', 'О.Ундрахбилэгийг давлаа', 'Тодрохоор энд харагдана', 'Та 5-р даваанд барилдана']) {
        expect(find.text(t), findsOneWidget, reason: t);
      }
      expect(find.byType(WinnerScreen), findsNothing);
      b.view = won(over: null);
      await later(tester, 6);
      expect(find.text('Энэ даваанд чөлөөтэй давлаа'), findsOneWidget);
      b.view = won(champion: true);
      await later(tester, 6);
      expect(find.text('Та түрүүллээ!'), findsOneWidget);
      expect(find.text(cup), findsOneWidget);
      expect(find.text('Өрсөлдөгч удахгүй тодорно'), findsNothing);
      await stop(tester);
    });

    testWidgets('хасагдсан: хэдэн бөх давсан; "ялагдсан" гэсэн үг, өрсөлдөгчийн нэр алга; явцыг бөхийн хэсгээс гаралгүй үзнэ', (tester) async {
      final b = Bukh(day('out', {'round': 4, 'lostTo': undrakh}));
      await open(tester, b);
      for (final t in ['Өнөөдөр 3 давлаа', cup, 'Өнөөдөр ялсан бөхчүүд', 'Т.Чулуунхүү']) {
        expect(find.text(t), findsOneWidget, reason: t);
      }
      expect(find.textContaining(RegExp('ялагд|хасагд', caseSensitive: false), skipOffstage: false), findsNothing);
      expect(find.text('О.Ундрахбилэг', skipOffstage: false), findsNothing);
      await tap(tester, 'Тэмцээний явцыг харах');
      expect(find.text('Одоо'), findsOneWidget);
      await tester.tap(find.bySemanticsLabel('Буцах'));
      await tester.pumpAndSettle();
      expect(find.text('Өнөөдөр 3 давлаа'), findsOneWidget);
      b.view = day('out', {'round': 1, 'beatenToday': <Json>[]});
      await later(tester, 31);
      expect(find.text('Барилдсанд баярлалаа'), findsOneWidget);
      expect(find.text('Өнөөдөр ялсан бөхчүүд'), findsNothing);
      expect(find.textContaining(RegExp(r'\b0\b')), findsNothing);
      await stop(tester);
    });

    testWidgets('хоёр өдрийн тэмцээн: бүх төлөвт "Энэ тэмцээнд", "Өнөөдөр" гэхгүй', (tester) async {
      for (final (v, texts) in [
        (matchDay(), ['Энэ тэмцээнд 3 бөхийг ялсан']),
        (won(champion: true), ['Энэ тэмцээнд ялсан бөхчүүд']),
        (day('out', {'round': 4}), ['Энэ тэмцээнд 3 давлаа', 'Энэ тэмцээнд ялсан бөхчүүд']),
      ]) {
        await open(tester, Bukh({...v, 'onlyToday': false}));
        for (final t in texts) {
          expect(find.text(t, skipOffstage: false), findsOneWidget, reason: t);
        }
        expect(find.textContaining('Өнөөдөр', skipOffstage: false), findsNothing);
        await stop(tester);
      }
    });

    testWidgets('360: "Болих" бичвэрийн доор, хайрцаг намхан, хүрэх талбай 48', (tester) async {
      await open(tester, Bukh(matchDay(ready: true)), size: const Size(360, 640));
      final title = tester.getRect(find.text(arrived)), off = tester.getRect(find.text('Болих'));
      expect(off.top, greaterThan(tester.getRect(find.text('Нэрээ дуудахыг хүлээнэ үү')).bottom - 1));
      expect(off.left, title.left);
      expect(tester.getSize(find.ancestor(of: find.text('Болих'), matching: find.byType(Tap)).first).height, greaterThanOrEqualTo(48));
      final box = tester.getSize(find.ancestor(of: find.text(arrived), matching: find.byType(DecoratedBox)).first);
      expect(box.height, lessThan(95)); // өмнө нь 4 мөр, 95
      await stop(tester);
      await open(tester, Bukh(matchDay(ready: true)));
      expect(tester.getRect(find.text('Болих')).left, greaterThan(tester.getRect(find.text(arrived)).right));
      await stop(tester);
    });

    testWidgets('360 x1.3: бүх төлөв багтана', (tester) async {
      for (final v in [
        normal(),
        normal(entry: {'status': 'pending', 'reason': ''}),
        normal(entry: {'status': 'withdrawn', 'reason': 'Эмчийн үзлэгт ороогүй тул холбоо хассан'}),
        matchDay(),
        matchDay(ready: true, ahead: 12),
        won(),
        won(champion: true),
        day('out', {'round': 4}),
        day('out', {'round': 1, 'beatenToday': <Json>[]}),
      ]) {
        final b = Bukh(v);
        await open(tester, b, size: const Size(360, 640), textScale: 1.3);
        expect(section, findsOneWidget);
        b.api.offline = true;
        await later(tester, 31);
        await tester.drag(find.byType(Scrollable).first, const Offset(0, -3000));
        await tester.pumpAndSettle();
        expect(tester.takeException(), isNull, reason: '${v['state']}');
        await stop(tester);
      }
    });
  });

  group('бүртгүүлэх', () {
    testWidgets('сервер баталсны дараа л хүсэлт явлаа гэнэ, Болих', (tester) async {
      final b = Bukh(normal());
      final reply = Completer<void>();
      b.api.on('POST /bukh/tournaments/2/entry', (_) async {
        await reply.future;
        b.view = normal(entry: {'status': 'pending', 'reason': ''});
        return Reply(201, {'status': 'pending', 'reason': ''});
      });
      b.api.on('DELETE /bukh/tournaments/2/entry', (_) {
        b.view = normal();
        return {'message': 'ok'};
      });
      await open(tester, b);
      await tester.tap(find.text('Бүртгүүлэх'));
      await tester.pump(const Duration(seconds: 1));
      expect(find.text(sending), findsOneWidget);
      expect(find.text('Бүртгүүлэх хүсэлт явлаа'), findsNothing);
      reply.complete();
      await tester.pumpAndSettle();
      expect(find.text('Бүртгүүлэх хүсэлт явлаа'), findsOneWidget);
      await tester.tap(find.text('Болих'));
      await tester.pumpAndSettle();
      expect(find.text('Бүртгүүлэх'), findsOneWidget);
      await stop(tester);
    });

    testWidgets('зөвшөөрсөн, татгалзсан, хассан шалтгаантай; хаалттай, нээгдээгүй бол товчгүй', (tester) async {
      final b = Bukh(normal(entry: {'status': 'approved', 'reason': ''}));
      await open(tester, b);
      expect(find.text('Бүртгэл зөвшөөрөгдсөн'), findsOneWidget);
      expect(find.text('Бүртгүүлэх'), findsNothing);
      await stop(tester);
      for (final (status, title) in [('rejected', 'Хүсэлтээс татгалзсан'), ('withdrawn', 'Холбоо таныг тэмцээнээс хассан')]) {
        await open(tester, Bukh(normal(entry: {'status': status, 'reason': 'Үзлэгт ороогүй'})));
        expect(find.text(title), findsOneWidget);
        expect(find.text('Үзлэгт ороогүй'), findsOneWidget);
        expect(find.text('Бүртгүүлэх'), findsOneWidget, reason: 'дахин бүртгүүлж болно');
        await stop(tester);
      }
      for (final (registration, text) in [('opens_later', 'Бүртгэл 1-р сарын 2-нд нээгдэнэ'), ('closed', 'Бүртгэл хаагдсан')]) {
        await open(tester, Bukh(normal(registration: registration)));
        expect(find.text(text), findsOneWidget);
        expect(find.text('Бүртгүүлэх'), findsNothing);
        await stop(tester);
      }
    });
  });

  group('Би танхимд ирлээ', () {
    testWidgets('удаан сервер: баталтал "Илгээж байна…", барилдааны дугаартай; Болих мөн адил', (tester) async {
      final b = Bukh(matchDay());
      var reply = Completer<void>();
      b.api.on('POST /bukh/ready', (_) async {
        await reply.future;
        b.view = matchDay(ready: true);
        return {'matchId': 11, 'readyAt': '2026-12-28T04:00:00Z'};
      });
      b.api.on('DELETE /bukh/ready', (_) async {
        await reply.future;
        b.view = matchDay();
        return {'matchId': 11, 'readyAt': null};
      });
      await open(tester, b);
      await tester.tap(find.text(arrive));
      for (var i = 0; i < 12; i++) {
        await tester.pump(const Duration(seconds: 1));
        expect(find.text(sending), findsOneWidget);
        expect(find.text(arrived), findsNothing);
      }
      await tester.tap(find.text(sending));
      reply.complete();
      await tester.pumpAndSettle();
      expect(find.text(arrived), findsOneWidget);
      expect(b.api.count('POST /bukh/ready'), 1);
      expect(body(b.api.sent.firstWhere((r) => r.method == 'POST')), {'matchId': 11});

      reply = Completer();
      await tester.tap(find.text('Болих'));
      await tester.pump(const Duration(seconds: 1));
      expect(find.text(arrived), findsOneWidget, reason: 'сервер баталтал болиогүй');
      expect(find.text(sending), findsOneWidget);
      reply.complete();
      await tester.pumpAndSettle();
      expect(find.text(arrive), findsOneWidget);
      expect(body(b.api.sent.lastWhere((r) => r.method == 'DELETE')), {'matchId': 11});
      await stop(tester);
    });

    testWidgets('баталсны дараа түүнээс өмнө илгээсэн хуучин хариу товчийг буцааж гаргахгүй', (tester) async {
      final b = Bukh(matchDay());
      await open(tester, b);
      final slow = Completer<void>(), old = b.view;
      b.api.on('GET /bukh/home', (_) async {
        await slow.future;
        return old;
      });
      b.api.on('POST /bukh/ready', (_) => {'matchId': 11, 'readyAt': '2026-12-28T04:00:00Z'});
      await tester.pump(const Duration(seconds: 6)); // шинэчлэлт явлаа
      await tester.tap(find.text(arrive));
      await tester.pump(const Duration(milliseconds: 100));
      expect(find.text(arrived), findsOneWidget);
      b.api.on('GET /bukh/home', (_) => matchDay(ready: true));
      slow.complete();
      for (var i = 0; i < 5; i++) {
        await tester.pump(const Duration(milliseconds: 10));
        expect(find.text(arrived), findsOneWidget);
      }
      await tester.pumpAndSettle();
      await stop(tester);
    });

    testWidgets('интернэтгүй: илгээсэн гэж харуулахгүй, өөрөө дахин илгээхгүй', (tester) async {
      final b = Bukh(matchDay());
      b.api.on('POST /bukh/ready', (_) => {'matchId': 11, 'readyAt': '2026-12-28T04:00:00Z'});
      await open(tester, b);
      b.api.offline = true;
      await tester.tap(find.text(arrive));
      await tester.pumpAndSettle();
      expect(find.text(arrived), findsNothing);
      expect(find.text(arrive), findsOneWidget);
      expect(find.text('Илгээгдсэн эсэх нь тодорхойгүй. Дахин дарна уу.'), findsOneWidget);
      b.api.offline = false;
      await later(tester, 20);
      expect(b.api.count('POST /bukh/ready'), 1);
      expect(find.text(arrive), findsOneWidget);
      expect(find.text('Илгээгдсэнгүй. Дахин дарна уу.'), findsOneWidget, reason: 'сервер аваагүй нь одоо тодорхой');
      await tester.tap(find.text(arrive));
      await tester.pump();
      expect(find.textContaining('Дахин дарна уу'), findsNothing);
      await tester.pumpAndSettle();
      await stop(tester);
    });

    testWidgets('намхан дэлгэцэд ч алдаа нь цэсний доор далд үлдэхгүй', (tester) async {
      final b = Bukh(matchDay());
      await open(tester, b, size: const Size(360, 640));
      b.api.offline = true;
      await tester.tap(find.text(arrive));
      await tester.pumpAndSettle();
      expect(tester.getBottomLeft(find.textContaining('тодорхойгүй')).dy, lessThan(565));
      await stop(tester);
    });

    testWidgets('хариу нь замдаа алдагдсан: серверээс асууж, хадгалсан бол илгээгдсэн гэнэ', (tester) async {
      final b = Bukh(matchDay());
      b.api.on('POST /bukh/ready', (_) {
        b.view = matchDay(ready: true);
        return const Reply(502, null);
      });
      await open(tester, b);
      await tester.tap(find.text(arrive));
      await tester.pumpAndSettle();
      expect(find.text(arrived), findsOneWidget);
      expect(find.textContaining('Дахин дарна уу'), findsNothing);
      await stop(tester);
    });

    testWidgets('409: шинэ төлөвийг ачаалж харуулна', (tester) async {
      final b = Bukh(matchDay());
      b.api.on('POST /bukh/ready', (_) {
        b.view = won();
        return const Reply(409, {'message': 'Таны барилдаан өөрчлөгдсөн байна. Дахин ачаална уу.'});
      });
      await open(tester, b);
      await tester.tap(find.text(arrive));
      await tester.pumpAndSettle();
      expect(find.text('Та яллаа!'), findsOneWidget);
      expect(find.text(arrive), findsNothing);
      expect(find.text('Таны барилдаан өөрчлөгдсөн байна.'), findsOneWidget);
      await stop(tester);
    });

    testWidgets('хоцорсон хариу өөр барилдаан дээр ирсэн гэж харуулахгүй', (tester) async {
      final b = Bukh(matchDay());
      final reply = Completer<void>();
      b.api.on('POST /bukh/ready', (_) async {
        await reply.future;
        return {'matchId': 11, 'readyAt': '2026-12-28T04:00:00Z'};
      });
      await open(tester, b);
      await tester.tap(find.text(arrive));
      await tester.pump(const Duration(seconds: 1));
      b.view = matchDay(id: 20, opponent: tengis, round: 5);
      await later(tester, 6);
      expect(find.text('Д.Тэнгисболд'), findsOneWidget);
      expect(find.text(arrive), findsOneWidget);
      // Хариуны дараах ачаалал удаан: тэр хооронд ч шинэ барилдаанд "мэдлээ" гэхгүй
      final slow = Completer<void>();
      b.api.on('GET /bukh/home', (_) async {
        await slow.future;
        return b.view;
      });
      reply.complete();
      await tester.pump();
      await tester.pump(const Duration(seconds: 1));
      expect(find.text(arrived), findsNothing);
      expect(find.text(arrive), findsOneWidget);
      slow.complete();
      await tester.pumpAndSettle();
      expect(find.text(arrived), findsNothing);
      expect(find.text(arrive), findsOneWidget);
      await stop(tester);
    });
  });

  group('хуучин мэдээлэл', () {
    testWidgets('холболт тасарвал сүүлийн мэдээлэл хэвээр, хуучин гэж хэлнэ, "Дараагийнх нь та" гэхгүй; сэргэхэд буцна', (tester) async {
      final b = Bukh(matchDay());
      await open(tester, b);
      b.api.offline = true;
      await later(tester, 6);
      expect(find.textContaining('Интернэт алга'), findsOneWidget);
      expect(find.text('Дараагийнх нь та'), findsNothing);
      expect(find.text('Таны барилдаан'), findsOneWidget);
      expect(find.text('О.Ундрахбилэг'), findsOneWidget);
      expect(find.text('Одоо барилдаж байна', skipOffstage: false), findsNothing);
      await later(tester, 125);
      expect(find.textContaining('2 минутын өмнөх'), findsOneWidget);
      b.api.offline = false;
      b.view = matchDay(opponent: tengis);
      await tester.tap(find.text('Дахин оролдох'));
      await tester.pumpAndSettle();
      expect(find.textContaining('Интернэт алга'), findsNothing);
      expect(find.text('Дараагийнх нь та'), findsOneWidget);
      expect(find.text('Д.Тэнгисболд'), findsOneWidget);
      await stop(tester);
    });

    testWidgets('хариу удаж байхад ч, апп ардаас ирэхэд ч хуучныг шинэ мэт харуулахгүй', (tester) async {
      final b = Bukh(matchDay());
      await open(tester, b);
      final slow = Completer<void>();
      b.api.on('GET /bukh/home', (_) async {
        await slow.future;
        return b.view;
      });
      for (var i = 0; i < 15; i++) {
        await tester.pump(const Duration(seconds: 1));
      }
      expect(find.text('Дараагийнх нь та'), findsNothing);
      expect(find.textContaining('Шинэчилж байна'), findsOneWidget);
      slow.complete();
      await tester.pumpAndSettle();
      expect(find.text('Дараагийнх нь та'), findsOneWidget);

      await lifecycle(tester, [AppLifecycleState.inactive, AppLifecycleState.hidden, AppLifecycleState.paused]);
      await tester.pump(const Duration(minutes: 10));
      final again = Completer<void>();
      b.api.on('GET /bukh/home', (_) async {
        await again.future;
        return b.view;
      });
      await lifecycle(tester, [AppLifecycleState.hidden, AppLifecycleState.inactive, AppLifecycleState.resumed]);
      await tester.pump(const Duration(milliseconds: 50));
      expect(find.text('Дараагийнх нь та'), findsNothing);
      expect(find.textContaining('Шинэчилж байна'), findsOneWidget);
      again.complete();
      await tester.pumpAndSettle();
      expect(find.text('Дараагийнх нь та'), findsOneWidget);
      await stop(tester);
    });
  });

  group('орох, гарах, эрх', () {
    testWidgets('интернэтгүй нээхэд бөхийн хэсэг, Интернэт алга, Дахин оролдох; сэргэхэд ачаална', (tester) async {
      final b = Bukh(matchDay())..api.offline = true;
      await open(tester, b);
      expect(section, findsOneWidget);
      expect(find.text('Интернэт алга'), findsOneWidget);
      b.api.offline = false;
      await tester.tap(find.text('Дахин оролдох'));
      await tester.pumpAndSettle();
      expect(find.text('Дараагийнх нь та'), findsOneWidget);
      await stop(tester);
    });

    testWidgets('удаан сервертэй нээхэд шууд бөхийн хэсэг, ачаалж байна', (tester) async {
      final b = Bukh(matchDay());
      b.api.on('GET /me', (_) => Completer<Object?>().future);
      b.api.on('GET /bukh/home', (_) => Completer<Object?>().future);
      await open(tester, b, settle: false);
      await tester.pump(const Duration(seconds: 1));
      expect(section, findsOneWidget);
      expect(find.text('Ачаалж байна…'), findsOneWidget);
      await tester.pump(const Duration(seconds: 15));
      await tester.pump();
      expect(find.text('Интернэт алга'), findsOneWidget);
      await stop(tester);
    });

    testWidgets('500, 404, ойлгомжгүй хариу, баталгаагүй 403 эрхийг хаахгүй', (tester) async {
      for (final (status, reply) in [
        (500, null),
        (403, {'message': 'x'}),
        (404, {'message': 'x'}),
        (200, '<html>'),
        (200, <String, Object?>{}),
        (200, {'wrestler': null}),
      ]) {
        final b = Bukh(matchDay());
        final state = await open(tester, b);
        b.api.on('GET /me', (_) => Reply(status, reply));
        b.api.on('GET /bukh/home', (_) => const Reply(403, {'message': 'x'}));
        await later(tester, 40);
        expect(section, findsOneWidget, reason: '$status $reply');
        expect(state.isWrestler, isTrue);
        expect(await saved(), '3');
        await stop(tester);
      }
    });

    testWidgets('ажилтан эрхийг нь хаахад: үзэгчийн нүүр, нэвтэрсэн хэвээр, нээлттэй хуудас, хадгалсан тэмдэг арилна', (tester) async {
      final b = Bukh(matchDay());
      final state = await open(tester, b);
      await tap(tester, 'Өрсөлдөгчөө судлах');
      b.me = null;
      await later(tester, 31);
      expect(section, findsNothing);
      expect(fan, findsOneWidget);
      expect(find.byType(WrestlerScreen), findsNothing);
      expect(state.loggedIn, isTrue);
      expect(find.text('Таны бөхийн эрх хаагдсан байна. Холбоонд хандана уу.'), findsOneWidget);
      expect(await saved(), isNull);
      await stop(tester);
    });

    testWidgets('апп нээлттэй байхад зөвшөөрвөл хэлнэ, өөрөө шилжүүлэхгүй; товчоор орно', (tester) async {
      final b = Bukh(normal())
        ..me = null
        ..request = 'pending';
      await open(tester, b, known: false);
      await later(tester, 5);
      b
        ..me = khasbaatar
        ..request = 'approved';
      await later(tester, 31);
      expect(find.text('Таны бөхийн эрх нээгдлээ'), findsOneWidget);
      expect(fan, findsOneWidget);
      expect(await saved(), '3');
      await tester.tap(find.text('Бөхийн хэсэг'));
      await tester.pumpAndSettle();
      expect(section, findsOneWidget);
      await stop(tester);
    });

    testWidgets('"Би" нээлттэй байхад эрх нь нээгдвэл мэдэгдэлтэй хамт хуудас нь шинэчлэгдэнэ', (tester) async {
      final b = Bukh(normal())
        ..me = null
        ..request = 'pending';
      await open(tester, b, known: false);
      await tester.pump(const Duration(seconds: 20));
      await tester.tap(meTab);
      await tester.pumpAndSettle();
      const asking = 'Хүсэлтийг холбоо шалгаж байна';
      await tester.scrollUntilVisible(find.text(asking), 100, scrollable: find.byType(Scrollable).first);
      b
        ..me = khasbaatar
        ..request = 'approved';
      await until(tester, () => find.text('Таны бөхийн эрх нээгдлээ').evaluate().isNotEmpty, seconds: 14);
      await tester.pump(const Duration(milliseconds: 50));
      await tester.pump(const Duration(milliseconds: 50));
      expect(find.text('Бөхийн эрх баталгаажсан'), findsOneWidget);
      expect(find.text(asking), findsNothing);
      await stop(tester);
    });

    testWidgets('бөх биш хүнд бөхийн хэсэг, товч нь харагдахгүй, байнга асуухгүй', (tester) async {
      final b = Bukh(normal())
        ..me = null
        ..request = '';
      final state = await open(tester, b, known: false);
      state.enterBukh();
      await tester.pumpAndSettle();
      expect(section, findsNothing);
      await later(tester, 300);
      expect(b.api.count('GET /me'), 1);
      expect(b.api.count('GET /bukh/home'), 0);
      await tester.tap(meTab);
      await tester.pumpAndSettle();
      expect(find.text('Бөхийн хэсэг рүү', skipOffstage: false), findsNothing);
      await stop(tester);
    });

    testWidgets('нэвтрэхэд шууд бөхийн хэсэг; Үзэгчийн хэсэг рүү, Миний хуудаснаас буцаж; гарахад арилна', (tester) async {
      final b = Bukh(normal());
      b.api.on(
        'POST /auth/login',
        (_) => {
          'token': 'new',
          'user': {...person, 'wrestler': khasbaatar},
        },
      );
      final state = await pumpApp(tester, b.api);
      expect(fan, findsOneWidget);
      await tester.tap(meTab);
      await tester.pumpAndSettle();
      await tester.enterText(field('Утасны дугаар'), '88110000');
      await tester.enterText(field('Нууц үг'), 'password-1');
      await tap(tester, 'Нэвтрэх');
      expect(section, findsOneWidget);
      expect(find.text('Ж.Хасбаатар'), findsOneWidget);
      expect(await saved(), '3');

      await tester.tap(find.text('Тэмцээн'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Би'));
      await tester.pumpAndSettle();
      await tap(tester, 'Үзэгчийн хэсэг рүү');
      expect(section, findsNothing);
      expect(state.tab, AppState.homeTab);
      await tester.tap(meTab);
      await tester.pumpAndSettle();
      await tap(tester, 'Бөхийн хэсэг рүү');
      expect(section, findsOneWidget);
      state.leaveBukh();
      await tester.pumpAndSettle();
      await tester.tap(meTab);
      await tester.pumpAndSettle();
      await tap(tester, 'Гарах');
      expect(fan, findsOneWidget);
      expect(state.isWrestler, isFalse);
      expect(await saved(), isNull);
      await stop(tester);
    });

    testWidgets('token хүчингүй болбол бөхийн хэсэг хаагдаж, тэмдэг арилна', (tester) async {
      final b = Bukh(matchDay());
      final state = await open(tester, b);
      b.api.on('GET /bukh/home', (_) => const Reply(401, {'message': 'x'}));
      await later(tester, 6);
      expect(fan, findsOneWidget);
      expect(state.loggedIn, isFalse);
      expect(await saved(), isNull);
      await stop(tester);
    });

    testWidgets('сануулга асаах гэж нэвтэрсэн бөхийн сануулга тавигдана', (tester) async {
      final b = Bukh(normal());
      b.api.on(
        'POST /auth/login',
        (_) => {
          'token': 'new',
          'user': {...person, 'wrestler': khasbaatar},
        },
      );
      b.api.on('PUT /me/reminders/2', (_) => {'ok': true});
      await pumpApp(tester, b.api);
      await tester.tap(find.text('Надад сануулаарай'));
      await tester.pumpAndSettle();
      await tester.enterText(field('Утасны дугаар'), '88110000');
      await tester.enterText(field('Нууц үг'), 'password-1');
      await tap(tester, 'Нэвтрэх');
      expect(b.api.count('PUT /me/reminders/2'), 1);
      expect(section, findsOneWidget);
      await stop(tester);
    });
  });

  group('"Яллаа!" дэлгэц', () {
    Json win(int id) => {'matchId': id, 'round': 4, 'final': false, 'finishedAt': '2026-12-28T04:08:00Z'};
    Json fol(Json w, List<Json> wins) => {
      ...w,
      'now': {'state': 'advanced', 'round': 5, 'wins': 1},
      'wins': wins,
    };

    testWidgets('бөхийн хэсэг дээр гарахгүй, үзэгчийн хэсэг рүү буцахад хураагдаж гарахгүй, дараагийнх нь гарна', (tester) async {
      final b = Bukh(normal());
      var follows = [fol(tengis, [])];
      b.api.on('GET /me/follows', (_) => follows);
      final state = await open(tester, b);
      state.leaveBukh();
      await later(tester, 7);
      state.enterBukh();
      await tester.pumpAndSettle();
      follows = [
        fol(tengis, [win(1)]),
      ];
      await later(tester, 40);
      expect(find.byType(WinnerScreen), findsNothing);
      state.leaveBukh();
      await later(tester, 7);
      expect(find.byType(WinnerScreen), findsNothing);
      follows = [
        fol(tengis, [win(1), win(2)]),
      ];
      await later(tester, 7);
      expect(find.byType(WinnerScreen), findsOneWidget);
      await stop(tester);
    });

    testWidgets('өөрийнх нь ялалтад хэзээ ч гарахгүй', (tester) async {
      final b = Bukh(normal());
      var follows = [fol(khasbaatar, []), fol(tengis, [])];
      b.api.on('GET /me/follows', (_) => follows);
      final state = await open(tester, b);
      state.leaveBukh();
      await later(tester, 7);
      follows = [
        fol(khasbaatar, [win(1)]),
        fol(tengis, []),
      ];
      await later(tester, 20);
      expect(find.byType(WinnerScreen), findsNothing);
      await stop(tester);
    });
  });

  test('нэрийн "-ийг/-ыг"', () {
    for (final (name, want) in [
      ('О.Ундрахбилэг', 'О.Ундрахбилэгийг'),
      ('Ж.Хасбаатар', 'Ж.Хасбаатарыг'),
      ('Э.Мөнгөнхүү', 'Э.Мөнгөнхүүг'),
      ('Д.Тэнгисболд', 'Д.Тэнгисболдыг'),
      ('Б.Тулга', 'Б.Тулгыг'),
      ('Б.Анхбаяр', 'Б.Анхбаярыг'),
      ('Г.Ганболор', 'Г.Ганболорыг'),
      ('С.Мөнхбат', 'С.Мөнхбатыг'),
      ('Б.Гантулга', 'Б.Гантулгыг'),
      ('Б.Батцэрэг', 'Б.Батцэрэгийг'),
      ('Б.Золтой', 'Б.Золтойг'),
      ('Х.Сүрэнхорлоо', 'Х.Сүрэнхорлоог'),
      ('Г.Уранбаатарж', 'Г.Уранбаатаржийг'),
      ('', ''),
    ]) {
      expect(accusative(name), want);
    }
  });
}
