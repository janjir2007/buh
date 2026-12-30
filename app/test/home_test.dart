import 'dart:async';

import 'package:buh_app/widgets/ui.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'helpers.dart';

Future<void> stop(WidgetTester tester) => tester.pumpWidget(const SizedBox());

final states = {
  'барилдаж байна': live(live: [onNow], next: [upNext]),
  'дараагийн барилдаан': live(next: [upNext]),
  'оноолт хүлээж байна': live(confirmed: false),
  'түрүү бөх': live(finalWinner: tengis),
};

/// Бүх элементийг дээрээс доош, дэлгэцээс гадуур ч
List<String> order(WidgetTester tester, List<String> texts) {
  final found = [for (final t in texts) (tester.getTopLeft(find.text(t, skipOffstage: false).first).dy, t)]..sort((a, b) => a.$1.compareTo(b.$1));
  return [for (final f in found) f.$2];
}

void main() {
  group('v2 бүтэц', () {
    for (final (name, live, texts, gone) in [
      (
        'тэмцээнтэй',
        true,
        ['Монгол бөх', 'Тэнгэрийн цом 2026', 'Бөхчүүд', 'Сүүлийн дүн', 'Миний дагадаг бөх', 'Бөхийн 3 энгийн дүрэм'],
        ['Удахгүй', 'Хаврын цом', 'Тасалбар авах'],
      ),
      (
        'тэмцээнгүй',
        false,
        ['Монгол бөх', 'Өвлийн баярын барилдаан', 'Бөхчүүд', 'Сүүлийн түрүү бөх', 'Бөхийн 3 энгийн дүрэм'],
        ['Шилдэг 3 бөх', 'Тасалбар авах'],
      ),
    ]) {
      testWidgets(name, (tester) async {
        final api = FakeApi(home(live: live ? states['барилдаж байна'] : null))
          ..on(
            'GET /me/follows',
            (_) => [
              {
                ...tengis,
                'now': {'state': 'advanced', 'round': 5, 'wins': 4, 'tournamentId': 1, 'onlyToday': true},
              },
            ],
          );
        // Өндөр дэлгэц: бүгд зэрэг зурагдана
        await pumpApp(tester, api, token: 't', size: const Size(390, 1600));
        expect(order(tester, texts), texts);
        for (final t in gone) {
          expect(find.text(t, skipOffstage: false), findsNothing, reason: t);
        }
        for (final icon in ['Бөх хайх', 'Миний хуудас', 'Нэвтрэх']) {
          expect(find.bySemanticsLabel(icon), findsNothing, reason: icon);
        }
        final boxes = [for (final t in ['Бөхчүүд', 'Чансаа']) tester.getRect(find.ancestor(of: find.text(t), matching: find.byType(Tap)).first)];
        expect([for (final b in boxes) b.height], [76, 76]);
        expect(boxes[1].left - boxes[0].right, 10);
        await stop(tester);
      });
    }
  });

  group('амьд тэмцээн', () {
    testWidgets('барилдаж байна', (tester) async {
      await pumpApp(tester, FakeApi(home(live: states['барилдаж байна'])));
      for (final text in [
        'Одоо болж байна',
        'Тэнгэрийн цом 2026',
        '6 бөх үлдсэн',
        'Э.Мөнгөнхүү',
        'С.Бүргэдхүү',
        'барилдаж\nбайна',
        'Тэмцээний явцыг харах',
        'Сүүлийн дүн',
      ]) {
        await seek(tester, text);
        expect(find.text(text), findsOneWidget, reason: text);
      }
      expect(find.text('Дараагийн барилдаан'), findsNothing);
      // Ялсан нь зүүн талд
      await seek(tester, 'Т.Чулуунхүү');
      expect(tester.getCenter(find.text('Д.Тэнгисболд')).dx, lessThan(tester.getCenter(find.text('Т.Чулуунхүү')).dx));
      await stop(tester);
    });

    testWidgets('дараагийн барилдаан', (tester) async {
      await pumpApp(tester, FakeApi(home(live: states['дараагийн барилдаан'])));
      for (final text in ['Дараагийн барилдаан', 'Ж.Хасбаатар', 'эсрэг', 'О.Ундрахбилэг']) {
        expect(find.text(text), findsOneWidget, reason: text);
      }
      expect(find.text('барилдаж\nбайна'), findsNothing);
      await stop(tester);
    });

    testWidgets('даваа дууссан, оноолт батлагдаагүй', (tester) async {
      await pumpApp(tester, FakeApi(home(live: states['оноолт хүлээж байна'])));
      expect(find.text('4-р даваа дууслаа.'), findsOneWidget);
      expect(find.text('Дараагийн оноолт удахгүй гарна'), findsOneWidget);
      await stop(tester);
    });

    testWidgets('1-р давааны оноолтыг буцаасан: дууссан даваа гэж хэлэхгүй', (tester) async {
      await pumpApp(tester, FakeApi(home(live: live(confirmed: false, round: null))));
      expect(find.textContaining('дууслаа'), findsNothing);
      expect(find.text('Оноолт удахгүй гарна'), findsOneWidget);
      await stop(tester);
    });

    testWidgets('финал дууссан: түрүү бөх', (tester) async {
      await pumpApp(tester, FakeApi(home(live: states['түрүү бөх'])));
      expect(find.text('Тэмцээн дууслаа'), findsOneWidget);
      expect(find.text('Түрүү бөх'), findsOneWidget);
      expect(find.text('Д.Тэнгисболд'), findsWidgets);
      expect(find.textContaining('үлдсэн'), findsNothing);
      await stop(tester);
    });

    testWidgets('олон дэвжээ: дагадаг бөхийнх эхэнд, миний бөхийн байдал', (tester) async {
      final api = FakeApi(
        home(
          live: live(
            live: [
              onNow,
              match(12, khasbaatar, undrakh, status: 'live'),
            ],
          ),
        ),
      );
      api.on(
        'GET /me/follows',
        (_) => [
          {
            ...khasbaatar,
            'now': {'state': 'live', 'round': 4, 'wins': 3, 'tournamentId': 1},
          },
          {
            ...tengis,
            'now': {'state': 'advanced', 'round': 5, 'wins': 4, 'tournamentId': 1, 'onlyToday': true},
          },
          {
            ...card(8, 'Г.Сүлдбаатар'),
            'now': {'state': 'advanced', 'round': 5, 'wins': 2, 'tournamentId': 1, 'onlyToday': false},
          },
          {
            ...card(9, 'Б.Түрүү'),
            'now': {'state': 'champion', 'round': 7, 'wins': 7, 'tournamentId': 1, 'onlyToday': true},
          },
          {...chuluun, 'now': null},
        ],
      );
      await pumpApp(tester, api, token: 't');
      await tester.pumpAndSettle();
      expect(find.text('О.Ундрахбилэг'), findsOneWidget);
      expect(find.text('Э.Мөнгөнхүү'), findsNothing);
      expect(find.text('Өөр 1 барилдаан болж байна'), findsOneWidget);
      await tester.scrollUntilVisible(find.text('Өнөөдөр 4 ялалт'), 200, scrollable: find.byType(Scrollable).first);
      expect(find.text('Миний дагадаг бөх'), findsOneWidget);
      expect(find.text('Энэ тэмцээнд 2 ялалт', skipOffstage: false), findsOneWidget);
      expect(find.text('Түрүүлсэн', skipOffstage: false), findsOneWidget);
      expect(find.text('Өнөөдөр 7 ялалт', skipOffstage: false), findsNothing);
      expect(find.text('Хасагдсан'), findsNothing);
      await stop(tester);
    });
  });

  testWidgets('тэмцээнгүй өдөр', (tester) async {
    await pumpApp(tester, FakeApi(home()));
    for (final text in [
      'Дараагийн тэмцээн',
      'Өвлийн баярын барилдаан',
      '1-р сарын 9, Бямба',
      '12',
      'Надад сануулаарай',
      'Сүүлийн түрүү бөх',
      'Тэнгэрийн цом 2026',
    ]) {
      await seek(tester, text);
      expect(find.text(text), findsOneWidget, reason: text);
    }
    await tester.scrollUntilVisible(find.text('Бөхийн 3 энгийн дүрэм'), 200, scrollable: find.byType(Scrollable).first);
    await tester.tap(find.text('Бөхийн 3 энгийн дүрэм'));
    await tester.pumpAndSettle();
    expect(find.text('Ялагдсан бөх хасагдана'), findsOneWidget);
    await tester.tap(find.text('Ойлголоо'));
    await tester.pumpAndSettle();
    expect(find.text('Ялагдсан бөх хасагдана'), findsNothing);
    await stop(tester);
  });

  testWidgets('товлосон тэмцээнгүй', (tester) async {
    await pumpApp(tester, FakeApi(home(upcoming: [], currentYear: 2027)));
    expect(find.text('Дараагийн тэмцээн хараахан товлогдоогүй байна'), findsOneWidget);
    expect(find.text('Надад сануулаарай'), findsNothing);
    await stop(tester);
  });

  group('шинэчлэлт', () {
    testWidgets('ачаалж байна → интернэтгүй → дахин оролдох', (tester) async {
      final api = FakeApi(home(live: states['барилдаж байна']));
      final wait = Completer<void>();
      final ok = api.routes['GET /home']!;
      api.on('GET /home', (r) async {
        await wait.future;
        return const Reply(500, {'message': 'x'});
      });
      await pumpApp(tester, api, settle: false);
      await tester.pump();
      expect(find.text('Ачаалж байна…'), findsOneWidget);
      api.offline = true;
      wait.complete();
      await tester.pumpAndSettle();
      expect(find.text('Ачаалж чадсангүй'), findsOneWidget);
      await tester.tap(find.text('Дахин оролдох'));
      await tester.pumpAndSettle();
      expect(find.text('Интернэт алга'), findsOneWidget);
      api
        ..offline = false
        ..on('GET /home', ok);
      await tester.tap(find.text('Дахин оролдох'));
      await tester.pumpAndSettle();
      expect(find.text('Э.Мөнгөнхүү'), findsOneWidget);
      expect(find.text('Интернэт алга'), findsNothing);
      await stop(tester);
    });

    testWidgets('шинэчилж чадаагүй ч сүүлийн мэдээлэл үлдэж, сэргэхэд мөр арилна', (tester) async {
      final api = FakeApi(home(live: states['барилдаж байна']));
      await pumpApp(tester, api);
      api.offline = true;
      await tester.pump(const Duration(seconds: 5));
      await tester.pumpAndSettle();
      expect(find.text('Интернэт алга'), findsOneWidget);
      expect(find.text('Э.Мөнгөнхүү'), findsOneWidget);
      api.offline = false;
      await tester.pump(const Duration(seconds: 5));
      await tester.pumpAndSettle();
      expect(find.text('Интернэт алга'), findsNothing);
      await stop(tester);
    });

    testWidgets('өмнөх хүсэлт дуустал шинийг эхлүүлэхгүй', (tester) async {
      final api = FakeApi(home(live: states['барилдаж байна']));
      await pumpApp(tester, api);
      expect(api.count('GET /home'), 1);
      final wait = Completer<void>();
      final ok = api.routes['GET /home']!;
      api.on('GET /home', (r) async {
        await wait.future;
        return ok(r);
      });
      await tester.pump(const Duration(seconds: 5));
      await tester.pump(const Duration(seconds: 7));
      expect(api.count('GET /home'), 2, reason: '12 секунд болсон ч хариугүй хүсэлт ганцхан');
      wait.complete();
      await tester.pump();
      await tester.pump(const Duration(seconds: 5));
      expect(api.count('GET /home'), 3);
      await stop(tester);
    });

    testWidgets('ард орвол зогсоно, буцаж ирмэгц шууд ачаална', (tester) async {
      final api = FakeApi(home(live: states['барилдаж байна']));
      await pumpApp(tester, api);
      for (final s in [AppLifecycleState.inactive, AppLifecycleState.hidden, AppLifecycleState.paused]) {
        tester.binding.handleAppLifecycleStateChanged(s);
      }
      await tester.pump(const Duration(minutes: 5));
      expect(api.count('GET /home'), 1);
      for (final s in [AppLifecycleState.hidden, AppLifecycleState.inactive, AppLifecycleState.resumed]) {
        tester.binding.handleAppLifecycleStateChanged(s);
      }
      await tester.pump(const Duration(milliseconds: 10));
      expect(api.count('GET /home'), 2);
      await stop(tester);
    });

    testWidgets('хариу хүлээж байхад ард орж буцвал дуусмагц нь дахин ачаална', (tester) async {
      final api = FakeApi(home(live: states['барилдаж байна']));
      await pumpApp(tester, api);
      final wait = Completer<void>();
      final ok = api.routes['GET /home']!;
      api.on('GET /home', (r) async {
        await wait.future;
        return ok(r);
      });
      await tester.pump(const Duration(seconds: 5));
      for (final s in [AppLifecycleState.inactive, AppLifecycleState.hidden, AppLifecycleState.inactive, AppLifecycleState.resumed]) {
        tester.binding.handleAppLifecycleStateChanged(s);
      }
      await tester.pump();
      expect(api.count('GET /home'), 2);
      wait.complete();
      await tester.pump(const Duration(milliseconds: 10));
      await tester.pump(const Duration(milliseconds: 10));
      expect(api.count('GET /home'), 3);
      await stop(tester);
    });

    testWidgets('өөр таб дээр байхад ачаалахгүй', (tester) async {
      final api = FakeApi(home(live: states['барилдаж байна']));
      await pumpApp(tester, api);
      await openPage(tester, 'Чансаа');
      await tester.pump(const Duration(seconds: 30));
      expect(api.count('GET /home'), 1);
      await tester.tap(find.text('Нүүр').last);
      await tester.pump(const Duration(milliseconds: 10));
      expect(api.count('GET /home'), 2);
      await stop(tester);
    });
  });

  group('сануулга', () {
    const on = 'Сануулахаар тохирлоо', off = 'Надад сануулаарай';

    /// Серверийн талд хадгалагдсан мэт
    FakeApi reminding(Set<int> saved) {
      final api = FakeApi(home());
      api
        ..on(
          'GET /me/reminders',
          (_) => [
            for (final id in saved)
              {
                'tournament': {'id': id, 'name': 'x', 'date': '2027-01-09'},
              },
          ],
        )
        ..on('PUT /me/reminders/2', (_) {
          saved.add(2);
          return {'on': true};
        })
        ..on('DELETE /me/reminders/2', (_) {
          saved.remove(2);
          return {'on': false};
        })
        ..on('POST /auth/login', (_) => {'token': 'new', 'user': <String, Object>{}});
      return api;
    }

    testWidgets('дэлгэц уншигчид: товч, асаалттай эсэх, сонгосон таб нь нэг зүйл', (tester) async {
      final handle = tester.ensureSemantics();
      await pumpApp(tester, reminding({2}), token: 't');
      expect(tester.getSemantics(find.text(on)), isSemantics(label: on, isButton: true, hasToggledState: true, isToggled: true));
      expect(tester.getSemantics(find.text('Нүүр')), isSemantics(label: 'Нүүр', isButton: true, hasSelectedState: true, isSelected: true));
      expect(tester.getSemantics(find.text('Барилдаан')), isSemantics(label: 'Барилдаан', isButton: true, hasSelectedState: true, isSelected: false));
      await stop(tester);
      handle.dispose();
    });

    testWidgets('асааж, унтраана', (tester) async {
      final saved = <int>{};
      await pumpApp(tester, reminding(saved), token: 't');
      await tester.tap(find.text(off));
      await tester.pumpAndSettle();
      expect(find.text(on), findsOneWidget);
      expect(saved, {2});
      await tester.pump(const Duration(seconds: 30));
      await tester.pumpAndSettle();
      expect(find.text(on), findsOneWidget, reason: 'шинэчлэлтийн дараа ч');
      await tester.tap(find.text(on));
      await tester.pumpAndSettle();
      expect(find.text(off), findsOneWidget);
      expect(saved, isEmpty);
      await stop(tester);
    });

    testWidgets('зочин: нэвтэрсний дараа тавигдаж, нүүр рүү буцна', (tester) async {
      final saved = <int>{};
      final api = reminding(saved);
      final state = await pumpApp(tester, api);
      await tester.tap(find.text(off));
      await tester.pumpAndSettle();
      expect(find.text('Утасны дугаар'), findsOneWidget);
      expect(saved, isEmpty);
      await tester.tap(find.text('Нэвтрэх').last);
      await tester.pumpAndSettle();
      expect(find.text('8 оронтой дугаараа бичнэ үү.'), findsOneWidget);
      expect(find.text('Хамгийн багадаа 8 тэмдэгт бичнэ үү.'), findsOneWidget);
      await tester.enterText(find.byType(EditableText).first, '88110001');
      await tester.enterText(find.byType(EditableText).last, 'password-1');
      await tester.tap(find.text('Нэвтрэх').last);
      await tester.pumpAndSettle();
      expect(find.text('Утасны дугаар'), findsNothing);
      expect(find.text(on), findsOneWidget);
      expect(saved, {2});
      expect(state.tab, 0);
      await stop(tester);
    });

    testWidgets('зочин алгасвал юу ч тавигдахгүй; буруу нууц үг дэлгэц дээрээ хэлнэ', (tester) async {
      final saved = <int>{};
      final api = reminding(saved)..on('POST /auth/login', (_) => const Reply(401, {'message': 'Утас эсвэл нууц үг буруу байна.'}));
      await pumpApp(tester, api);
      await tester.tap(find.text(off));
      await tester.pumpAndSettle();
      await tester.enterText(find.byType(EditableText).first, '88110001');
      await tester.enterText(find.byType(EditableText).last, 'password-1');
      await tester.tap(find.text('Нэвтрэх').last);
      await tester.pumpAndSettle();
      expect(find.text('Утас эсвэл нууц үг буруу байна.'), findsOneWidget);
      await tester.tap(find.text('Алгасах'));
      await tester.pumpAndSettle();
      expect(find.text(off), findsOneWidget);
      expect(saved, isEmpty);
      expect(api.count('PUT /me/reminders/2'), 0);
      await stop(tester);
    });

    testWidgets('цуцлагдсан бол шалтгааныг хэлж, унтраалттай үлдэнэ', (tester) async {
      final api = reminding({})..on('PUT /me/reminders/2', (_) => const Reply(409, {'message': 'Энэ тэмцээнд сануулга тавих боломжгүй.'}));
      await pumpApp(tester, api, token: 't');
      await tester.tap(find.text(off));
      await tester.pumpAndSettle();
      expect(find.text('Энэ тэмцээнд сануулга тавих боломжгүй.'), findsOneWidget);
      expect(find.text(off), findsOneWidget);
      await stop(tester);
    });

    testWidgets('хүчингүй token: гаргаж, зочны нүүр хэвээр', (tester) async {
      final api = reminding({2})
        ..on('GET /me/follows', (_) => const Reply(401, {'message': 'x'}))
        ..on('GET /me/reminders', (_) => const Reply(401, {'message': 'x'}));
      final state = await pumpApp(tester, api, token: 'old');
      expect(state.loggedIn, false);
      expect(find.text(off), findsOneWidget);
      await stop(tester);
    });
  });

  // Багтаагүй текст (overflow) тестийг өөрөө унагана
  group('жижиг утас, том үсэг', () {
    for (final (name, data) in [...states.entries.map((e) => (e.key, home(live: e.value))), ('тэмцээнгүй', home())]) {
      for (final (size, scale) in [(const Size(360, 640), 1.0), (const Size(360, 640), 1.3), (const Size(390, 844), 1.3)]) {
        testWidgets('$name ${size.width.toInt()} x$scale', (tester) async {
          await pumpApp(tester, FakeApi(data), size: size, textScale: scale);
          for (var i = 0; i < 6; i++) {
            await tester.drag(find.byType(Scrollable).first, const Offset(0, -300));
            await tester.pumpAndSettle();
          }
          expect(tester.takeException(), null);
          await stop(tester);
        });
      }
    }
    testWidgets('бөхийн нэр мөр дундуур тасрахгүй', (tester) async {
      Future<void> oneLine(String name) async {
        await tester.scrollUntilVisible(find.text(name), 100, scrollable: find.byType(Scrollable).first);
        final text = tester.widget<Text>(find.text(name).first);
        expect(tester.getSize(find.text(name).first).height, lessThan(text.style!.fontSize! * 1.3 * 1.6), reason: name);
      }

      await pumpApp(
        tester,
        FakeApi(home(live: live(live: [onNow]))),
        size: const Size(360, 640),
        textScale: 1.3,
      );
      for (final n in ['Э.Мөнгөнхүү', 'С.Бүргэдхүү', 'Т.Чулуунхүү']) {
        await oneLine(n);
      }
      await stop(tester);
      await pumpApp(
        tester,
        FakeApi(home(live: live(next: [upNext]))),
        size: const Size(360, 640),
        textScale: 1.3,
      );
      await oneLine('О.Ундрахбилэг');
      await stop(tester);
      await pumpApp(tester, FakeApi(home()), size: const Size(360, 640), textScale: 1.3);
      await oneLine('Д.Тэнгисболд');
      await stop(tester);
    });
    testWidgets('нэвтрэх 360 x1.3', (tester) async {
      await pumpApp(tester, FakeApi(home()), size: const Size(360, 640), textScale: 1.3);
      await tester.tap(meTab);
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.text('Нэвтрэх').last);
      await tester.tap(find.text('Нэвтрэх').last);
      await tester.pumpAndSettle();
      expect(tester.takeException(), null);
      await stop(tester);
    });
  });
}
