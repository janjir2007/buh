import 'dart:async';

import 'package:buh_app/labels.dart';
import 'package:buh_app/widgets/matches.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'helpers.dart';

Future<void> stop(WidgetTester tester) => tester.pumpWidget(const SizedBox());

Json done(int id, Json winner, Json? loser, {int round = 4}) => {
  ...match(id, winner, loser ?? winner, status: 'done', winnerId: winner['id']),
  'round': round,
  'blue': loser,
  'bye': loser == null,
};

Json detail(Json t, int round, List<Json> matches) => {
  'serverTime': '2026-12-28T04:08:24.000Z',
  ...t,
  'rounds': <Object>[],
  'round': {'round': round, 'total': matches.length, 'done': matches.where((m) => m['status'] == 'done').length, 'matches': matches},
};

/// Амьд тэмцээнтэй сервер: даваа бүрийн хосыг [rounds]-оос
FakeApi liveApi(Json t, Map<int, List<Json>> rounds) {
  final api = FakeApi(home(live: t));
  api.on('GET /tournaments/1', (r) {
    final n = int.parse(r.url.queryParameters['round'] ?? '4');
    return rounds[n] == null ? const Reply(404, {'message': 'Энэ давааны оноолт хараахан гараагүй байна.'}) : detail(t, n, rounds[n]!);
  });
  return api;
}

int asked(FakeApi api, int round) =>
    api.sent.where((r) => r.url.path.endsWith('/tournaments/1') && r.url.queryParameters['round'] == '$round').length;

final running = live(live: [onNow], next: [upNext]);
final demoRounds = {
  1: [done(1, monhon, null, round: 1), done(2, tengis, burged, round: 1)],
  3: [done(31, tengis, burged, round: 3)],
  4: [result, onNow, upNext],
};

Future<void> openTab(WidgetTester tester) async {
  await tester.tap(find.text('Барилдаан'));
  await tester.pumpAndSettle();
}

Future<void> openResults(WidgetTester tester) async {
  await openTab(tester);
  await tester.tap(find.text('Дүн'));
  await tester.pumpAndSettle();
}

void main() {
  group('Одоо', () {
    testWidgets('барилдаж байна: цаг серверээс, секунд тутам', (tester) async {
      await pumpApp(tester, liveApi(running, demoRounds));
      await openTab(tester);
      final shown = tester.widget<Text>(find.descendant(of: find.byType(MatchClock), matching: find.byType(Text)).first).data!;
      expect(shown, matches(RegExp(r'^8:2\d$')));
      expect(find.text('минут'), findsOneWidget);
      for (final text in ['Одоо барилдаж байна', 'Э.Мөнгөнхүү', 'Хэнтий', '6 бөх үлдсэн', '64', '1-р', '6-р', 'Дараа нь', 'О.Ундрахбилэг']) {
        expect(find.text(text).hitTestable(), findsOneWidget, reason: text);
      }
      await tester.scrollUntilVisible(find.text('Д.Тэнгисболд'), 200, scrollable: find.byType(Scrollable).last);
      expect(find.text('Дууссан'), findsOneWidget);
      await stop(tester);
    });

    testWidgets('цаг эхлэхээс өмнө байсан ч сөрөг биш', (tester) async {
      await pumpApp(
        tester,
        liveApi(
          live(
            live: [match(10, monhon, burged, status: 'live', startedAt: '2026-12-28T05:00:00Z')],
          ),
          demoRounds,
        ),
      );
      await openTab(tester);
      expect(find.text('0:00'), findsOneWidget);
      await stop(tester);
    });

    testWidgets('олон дэвжээ: бусад нь тусдаа, цагтайгаа', (tester) async {
      await pumpApp(
        tester,
        liveApi(
          live(
            live: [
              onNow,
              match(12, khasbaatar, undrakh, status: 'live', startedAt: '2026-12-28T03:00:00Z'),
            ],
          ),
          demoRounds,
        ),
      );
      await openTab(tester);
      expect(find.text('Мөн барилдаж байна'), findsOneWidget);
      expect(find.byType(MatchClock), findsNWidgets(2));
      expect(find.text('цаг'), findsOneWidget);
      await stop(tester);
    });

    testWidgets('дараагийнх, оноолт хүлээж байна, түрүү бөх', (tester) async {
      await pumpApp(tester, liveApi(live(next: [upNext]), demoRounds));
      await openTab(tester);
      expect(find.text('Дараагийн барилдаан'), findsOneWidget);
      expect(find.text('Ж.Хасбаатар'), findsOneWidget, reason: 'доод жагсаалтад давхардахгүй');
      expect(find.text('Дараа нь'), findsNothing);
      await stop(tester);

      await pumpApp(tester, liveApi(live(confirmed: false), demoRounds));
      await openTab(tester);
      expect(find.text('4-р даваа дууслаа.'), findsOneWidget);
      await stop(tester);

      await pumpApp(tester, liveApi(live(finalWinner: tengis), demoRounds));
      await openTab(tester);
      expect(find.text('Түрүү бөх'), findsOneWidget);
      expect(find.textContaining('үлдсэн'), findsNothing);
      await stop(tester);
    });

    testWidgets('тэмцээнгүй өдөр: дараагийнх нь хэзээ, сүүлийн дүн рүү', (tester) async {
      final api = FakeApi(home());
      api.on(
        'GET /tournaments/1',
        (_) => detail(
          {
            ...live(finalWinner: tengis, status: 'finished'),
            'counts': {'round': 6, 'total': 1, 'done': 1},
          },
          6,
          [done(60, tengis, monhon, round: 6)],
        ),
      );
      await pumpApp(tester, api);
      await openTab(tester);
      expect(find.text('Одоо тэмцээн болохгүй байна'), findsOneWidget);
      expect(find.textContaining('Өвлийн баярын барилдаан, 1-р сарын 9, Бямба'), findsOneWidget);
      await tester.tap(find.text('Сүүлийн тэмцээний дүн'));
      await tester.pumpAndSettle();
      expect(find.text('6-р даваа'), findsOneWidget);
      expect(find.text('Финал'), findsOneWidget);
      expect(find.text('Үргэлжилж буй барилдаан'), findsNothing);
      await stop(tester);
    });
  });

  group('Дүн', () {
    testWidgets('даваа бүрийг нэг л удаа ачаална; шинэчлэлт дууссан давааг дахин татахгүй', (tester) async {
      final api = liveApi(running, demoRounds);
      await pumpApp(tester, api);
      await openResults(tester);
      expect(find.text('4-р даваа'), findsOneWidget);
      expect(find.text('2 барилдаан үлдсэн'), findsOneWidget);
      expect(find.byType(ResultCard), findsOneWidget, reason: 'зөвхөн дууссан нь');
      await tester.tap(find.text('3'));
      await tester.pumpAndSettle();
      expect(find.text('3-р даваа'), findsOneWidget);
      expect(find.text('1 бөх үлдсэн'), findsOneWidget);
      await tester.tap(find.text('1'));
      await tester.pumpAndSettle();
      expect(find.text('Чөлөөтэй давсан'), findsOneWidget);
      await tester.tap(find.text('4'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('3'));
      await tester.pumpAndSettle();
      await tester.pump(const Duration(seconds: 20));
      expect([asked(api, 1), asked(api, 3), asked(api, 4)], [1, 1, 1]);
      await stop(tester);
    });

    testWidgets('шинэ дүн гарахад зөвхөн тэр давааг дахин ачаална', (tester) async {
      var t = running;
      final rounds = {...demoRounds};
      final api = liveApi(running, rounds);
      api.on('GET /home', (_) => home(live: t));
      await pumpApp(tester, api);
      await openResults(tester);
      expect(asked(api, 4), 1);
      final newer = done(10, monhon, burged);
      t = {
        ...live(next: [upNext]),
        'counts': {'round': 4, 'total': 3, 'done': 2, 'live': 0, 'pending': 1},
        'lastResults': [newer, result],
      };
      rounds[4] = [result, newer, upNext];
      await tester.pump(const Duration(seconds: 5));
      await tester.pumpAndSettle();
      expect(asked(api, 4), 2);
      expect(find.text('1 барилдаан үлдсэн'), findsOneWidget);
      expect(find.byType(ResultCard), findsNWidgets(2));
      await stop(tester);
    });

    testWidgets('дүн буцаагдаад дахин орвол хуучин ялагч үлдэхгүй', (tester) async {
      Json t(Json m, {int round = 5}) => {
        ...running,
        'live': <Object>[],
        'next': <Object>[],
        'currentRound': round,
        'counts': {'round': round, 'total': 1, 'done': round == 5 ? 0 : 1, 'live': 0, 'pending': 0},
        'lastResults': [m],
      };
      final first = done(41, monhon, burged), second = done(41, burged, monhon);
      var now = t(first);
      final rounds = {
        ...demoRounds,
        4: [first],
        5: [
          {...upNext, 'round': 5},
        ],
      };
      final api = liveApi(now, rounds)..on('GET /home', (_) => home(live: now));
      await pumpApp(tester, api);
      await openResults(tester); // 5-д дүн алга: 4-өөс эхэлнэ
      expect(find.text('4-р даваа'), findsOneWidget);
      await tester.tap(find.text('5'));
      await tester.pumpAndSettle();
      expect(find.text('Энэ даваанд дүн хараахан гараагүй байна'), findsOneWidget);
      now = t(second, round: 4);
      rounds[4] = [second];
      await tester.pump(const Duration(seconds: 5));
      await tester.pumpAndSettle();
      now = t(second);
      await tester.pump(const Duration(seconds: 5));
      await tester.pumpAndSettle();
      await tester.tap(find.text('4'));
      await tester.pumpAndSettle();
      expect(tester.getCenter(find.text('С.Бүргэдхүү')).dx, lessThan(tester.getCenter(find.text('Э.Мөнгөнхүү')).dx));
      await stop(tester);
    });

    testWidgets('эхлээгүй даваа: хүсэлт илгээхгүй', (tester) async {
      final api = liveApi(running, demoRounds);
      await pumpApp(tester, api);
      await openResults(tester);
      await tester.tap(find.text('6'));
      await tester.pumpAndSettle();
      expect(find.text('Энэ даваа эхлээгүй байна'), findsOneWidget);
      expect(find.text('5-р давааны дараа энд гарна.'), findsOneWidget);
      expect(find.text('2 бөх барилдана'), findsOneWidget);
      expect(asked(api, 6), 0);
      await stop(tester);
    });

    testWidgets('ажилтан оноолтыг буцаавал (404) одоогийн даваа руу', (tester) async {
      final rounds = {...demoRounds};
      final api = liveApi(running, rounds);
      await pumpApp(tester, api);
      await openResults(tester);
      rounds.remove(3);
      await tester.tap(find.text('3'));
      await tester.pumpAndSettle();
      expect(find.text('4-р даваа'), findsOneWidget);
      await stop(tester);
    });

    testWidgets('ачаалж байна, интернэтгүй, дахин оролдох; хуучин мэдээлэл үлдэнэ', (tester) async {
      final api = liveApi(running, demoRounds);
      final ok = api.routes['GET /tournaments/1']!;
      final wait = Completer<void>();
      api.on('GET /tournaments/1', (http.Request r) async {
        await wait.future;
        return ok(r);
      });
      await pumpApp(tester, api);
      await openTab(tester);
      await tester.tap(find.text('Дүн'));
      await tester.pump();
      expect(find.text('Ачаалж байна…'), findsOneWidget);
      wait.complete();
      await tester.pumpAndSettle();
      expect(find.byType(ResultCard), findsOneWidget);
      api.offline = true;
      await tester.tap(find.text('3'));
      await tester.pumpAndSettle();
      expect(find.text('Интернэт алга'), findsOneWidget);
      expect(find.text('Дахин оролдох'), findsOneWidget);
      await tester.tap(find.text('4'));
      await tester.pump(const Duration(seconds: 5));
      await tester.pumpAndSettle();
      expect(find.byType(ResultCard), findsOneWidget);
      expect(find.text('Интернэт алга'), findsOneWidget);
      api.offline = false;
      await tester.tap(find.text('3'));
      await tester.pumpAndSettle();
      expect(find.byType(ResultCard), findsOneWidget);
      await stop(tester);
    });

    testWidgets('нэг ч тэмцээн болоогүй', (tester) async {
      await pumpApp(tester, FakeApi({...home(), 'lastChampion': null}));
      await openResults(tester);
      expect(find.text('Дүн хараахан алга'), findsOneWidget);
      await stop(tester);
    });

    testWidgets('1024 бөх: 512 хосоос зөвхөн харагдах нь зурагдана, 10 даваа багтана', (tester) async {
      final many = [for (var i = 0; i < 512; i++) done(1000 + i, card(2000 + i, 'Ялагч $i'), card(3000 + i, 'Ялагдагч $i'), round: 1)];
      final t = {
        ...running,
        'wrestlers': 1024,
        'remaining': 512,
        'totalRounds': 10,
        'currentRound': 1,
        'counts': {'round': 1, 'total': 512, 'done': 512, 'live': 0, 'pending': 0},
      };
      await pumpApp(tester, liveApi(t, {1: many}), size: const Size(360, 640), textScale: 1.3);
      await openResults(tester);
      expect(find.byType(ResultCard).evaluate().length, lessThan(12));
      await tester.drag(find.text('5'), const Offset(-300, 0));
      await tester.pumpAndSettle();
      await tester.tap(find.text('10'));
      await tester.pumpAndSettle();
      expect(find.text('10-р даваа'), findsOneWidget);
      await tester.tap(find.text('Одоо'));
      await tester.pumpAndSettle();
      expect(find.text('1024'), findsOneWidget);
      await stop(tester);
    });
  });

  testWidgets('нүүрнээс: явц → Одоо, Бүх дүн → Дүн', (tester) async {
    await pumpApp(tester, liveApi(running, demoRounds));
    await tester.tap(find.text('Тэмцээний явцыг харах'));
    await tester.pumpAndSettle();
    expect(find.text('Одоо барилдаж байна'), findsOneWidget);
    await tester.tap(find.bySemanticsLabel('Буцах'));
    await tester.pumpAndSettle();
    await seek(tester, 'Бүх дүн');
    await tester.ensureVisible(find.text('Бүх дүн'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Бүх дүн'));
    await tester.pumpAndSettle();
    expect(find.text('4-р даваа'), findsOneWidget);
    await stop(tester);
  });

  for (final (name, t) in [
    (
      'барилдаж байна',
      live(
        live: [
          onNow,
          match(12, khasbaatar, undrakh, status: 'live', startedAt: '2026-12-28T01:00:00Z'),
        ],
        next: [upNext],
      ),
    ),
    ('дараагийнх', live(next: [upNext])),
    ('хүлээж байна', live(confirmed: false)),
    ('түрүү бөх', live(finalWinner: tengis)),
  ]) {
    testWidgets('360 x1.3 багтана: $name', (tester) async {
      await pumpApp(tester, liveApi(t, demoRounds), size: const Size(360, 640), textScale: 1.3);
      await openTab(tester);
      for (var i = 0; i < 4; i++) {
        await tester.drag(find.byType(Scrollable).last, const Offset(0, -300));
        await tester.pumpAndSettle();
      }
      await tester.tap(find.text('Дүн'));
      await tester.pumpAndSettle();
      expect(tester.takeException(), null);
      await stop(tester);
    });
  }

  test('цагийн бичиглэл цаг давахад', () => expect(clockText(const Duration(minutes: 68, seconds: 24)), '1:08:24'));
}
