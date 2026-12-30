import 'package:buh_app/screens/fan/winner_screen.dart';
import 'package:buh_app/state.dart';
import 'package:buh_app/widgets/motion.dart';
import 'package:buh_app/widgets/ui.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'bukh_test.dart' show Bukh, matchDay, normal, won;
import 'helpers.dart';
import 'matches_test.dart' show demoRounds, liveApi, running;
import 'ranking_test.dart' show rankApi, stop;
import 'winner_test.dart' show Follows, fol, win;

/// [f] гарч ирэх хүртэл, хөдөлгөөн бараг урагшлуулахгүйгээр
Future<void> until(WidgetTester tester, Finder f) async {
  for (var i = 0; i < 60; i++) {
    await tester.pump(const Duration(milliseconds: 1));
    if (f.evaluate().isNotEmpty) return;
  }
  fail('Гарч ирсэнгүй: $f');
}

/// [seconds] хугацаанд [f] ямар ямар байранд харагдсан
Future<Set<Offset>> places(WidgetTester tester, Finder f, int seconds) async {
  final seen = <Offset>{};
  for (var i = 0; i < seconds * 10; i++) {
    await tester.pump(const Duration(milliseconds: 100));
    seen.add(tester.getTopLeft(f));
  }
  return seen;
}

/// Дэлгэц нэг ч удаа амрахгүй хөдөлж байна уу (цомны гялбаа 5 секундын 1-д л)
Future<bool> restless(WidgetTester tester) async {
  for (var i = 0; i < 60; i++) {
    await tester.pump(const Duration(milliseconds: 100));
    if (tester.binding.transientCallbackCount == 0) return false;
  }
  return true;
}

Future<void> small(WidgetTester tester, Widget child, {bool still = false}) => tester.pumpWidget(
  MediaQuery(
    data: MediaQueryData(disableAnimations: still),
    child: Directionality(
      textDirection: TextDirection.ltr,
      child: Center(child: child),
    ),
  ),
);

const second = Duration(seconds: 1);

void main() {
  final red = find.text('Э.Мөнгөнхүү');

  testWidgets('Нүүр: хоёр бөх хажуугаас орж ирнэ; 5 секунд тутмын шинэчлэлт дахин эхлүүлэхгүй, өөр барилдаан бол дахин', (tester) async {
    var data = home(live: live(live: [onNow]));
    final api = FakeApi(data)..on('GET /home', (_) => data);
    await pumpApp(tester, api, motion: true, settle: false);
    await until(tester, red);
    final start = tester.getTopLeft(red).dx;
    await tester.pump(second);
    await tester.pump(second);
    final end = tester.getTopLeft(red);
    expect(end.dx - start, closeTo(60, 1));
    final asked = api.count('GET /home');
    expect(await places(tester, red, 12), {end});
    expect(api.count('GET /home'), greaterThan(asked), reason: 'шинэчлэгдсэн байх ёстой');

    // Өөр хос: дахин орж ирнэ
    data = home(
      live: live(
        live: [
          {...onNow, 'id': 77},
        ],
      ),
    );
    expect((await places(tester, red, 6)).length, greaterThan(1));
    await stop(tester);
  });

  testWidgets('Нүүр 360x640: доорх хэсгүүд дараалан; гүйлгээд буцахад, шинэчлэхэд хөдлөхгүй', (tester) async {
    await pumpApp(tester, FakeApi(home()), size: const Size(360, 640), motion: true, settle: false);
    final name = find.text('Сүүлийн түрүү бөх');
    await until(tester, name);
    final start = tester.getTopLeft(name).dy;
    await tester.pump(second);
    await tester.pump(second);
    final end = tester.getTopLeft(name);
    expect(start - end.dy, closeTo(22, 1));
    // Чирэхгүй: ирмэг дээр дэлгэц сунаж буцдаг нь (Android) хэмжилтэд орно
    final scroll = tester.state<ScrollableState>(find.byType(Scrollable).first).position;
    expect(scroll.maxScrollExtent, greaterThan(0));
    scroll.jumpTo(scroll.maxScrollExtent);
    await tester.pump(second);
    scroll.jumpTo(0);
    await tester.pump();
    expect(await places(tester, name, 3), {end});
    await stop(tester);
  });

  testWidgets('Барилдаан: интернэт тасрахад бөхчүүд дахин орж ирэхгүй', (tester) async {
    final api = liveApi(running, demoRounds);
    await pumpApp(tester, api, motion: true);
    await tester.tap(find.text('Барилдаан'));
    await until(tester, red);
    await tester.pump(second);
    await tester.pump(second);
    final x = tester.getTopLeft(red).dx;
    api.offline = true;
    final off = await places(tester, red, 7);
    expect(find.text('Интернэт алга'), findsOneWidget);
    api.offline = false;
    final on = await places(tester, red, 7);
    expect(find.text('Интернэт алга'), findsNothing);
    expect({for (final p in off.union(on)) p.dx}, {x});
    await stop(tester);
  });

  testWidgets('Дүн: даваа солигдоход мөр дахин орж ирнэ, шинэ дүн ирэхэд үгүй', (tester) async {
    await pumpApp(tester, liveApi(running, demoRounds), motion: true);
    await tester.tap(find.text('Барилдаан'));
    await tester.pump(second);
    await tester.tap(find.text('Дүн'));
    for (final (round, name) in [(null, 'Т.Чулуунхүү'), ('3', 'С.Бүргэдхүү')]) {
      if (round != null) await tester.tap(find.text(round));
      final row = find.text(name);
      await until(tester, row);
      final start = tester.getTopLeft(row).dy;
      await tester.pump(second);
      await tester.pump(second);
      final end = tester.getTopLeft(row);
      expect(start - end.dy, closeTo(22, 1), reason: name);
      expect(await places(tester, row, 7), {end});
    }
    await stop(tester);
  });

  testWidgets('Чансаа: тавцан доороос өргөгдөнө, таб солиход дахин', (tester) async {
    await pumpApp(tester, rankApi(), motion: true);
    await openPage(tester, 'Чансаа', settle: false);
    final first = find.text('4300 оноо');
    for (final tab in [null, 'Улсын']) {
      if (tab != null) await tester.tap(find.text(tab));
      await until(tester, first);
      final start = tester.getTopLeft(first).dy;
      await tester.pump(second);
      await tester.pump(second);
      expect(start - tester.getTopLeft(first).dy, greaterThan(100), reason: tab);
    }
    await stop(tester);
  });

  testWidgets('Reduce motion: эхний зургаасаа эцсийн байдалтай, юу ч хөдлөхгүй', (tester) async {
    for (final (name, view) in [('live', home(live: live(live: [onNow]))), ('quiet', home())]) {
      await pumpApp(tester, FakeApi(view), settle: false);
      final f = name == 'live' ? red : find.text('Сүүлийн түрүү бөх');
      await until(tester, f);
      expect(await places(tester, f, 7), hasLength(1), reason: name);
      expect(await restless(tester), isFalse, reason: name);
      await stop(tester);
    }
    for (final view in [normal(), matchDay(), won()]) {
      await pumpApp(tester, Bukh(view).api, token: 't', wrestlerId: 3);
      expect(tester.binding.transientCallbackCount, 0, reason: '${view['state']}');
      expect(find.descendant(of: find.byType(Confetti), matching: find.byType(CustomPaint)), findsNothing);
      await stop(tester);
    }
  });

  testWidgets('далд таб дээр төгсгөлгүй хөдөлгөөн зогсоно', (tester) async {
    for (final view in [home(live: live(live: [onNow])), home()]) {
      await pumpApp(tester, FakeApi(view), motion: true);
      expect(await restless(tester), isTrue);
      await tester.tap(find.text('Тасалбар'));
      await tester.pump(second);
      expect(await restless(tester), isFalse);
      await stop(tester);
    }
  });

  testWidgets('360 x1.3: хөдөлж байхдаа ч халихгүй', (tester) async {
    for (final view in [home(live: live(live: [onNow], next: [upNext])), home()]) {
      await pumpApp(tester, FakeApi(view), size: const Size(360, 640), textScale: 1.3, motion: true, settle: false);
      for (var i = 0; i < 40; i++) {
        await tester.pump(const Duration(milliseconds: 50));
        expect(tester.takeException(), isNull);
      }
      await stop(tester);
    }
    for (final view in [normal(), matchDay(), won()]) {
      await pumpApp(tester, Bukh(view).api, token: 't', wrestlerId: 3, size: const Size(360, 640), textScale: 1.3, motion: true, settle: false);
      for (var i = 0; i < 40; i++) {
        await tester.pump(const Duration(milliseconds: 50));
        expect(tester.takeException(), isNull);
      }
      await stop(tester);
    }
  });

  group('алтан цаас', () {
    final paper = find.descendant(of: find.byType(Confetti), matching: find.byType(CustomPaint));

    testWidgets('"Та яллаа!": нэг ялалтад нэг удаа, таб солиод, хэсэг солиод буцахад үгүй', (tester) async {
      final b = Bukh(won());
      final state = await pumpApp(tester, b.api, token: 't', wrestlerId: 3, motion: true);
      expect(paper, findsOneWidget);
      await tester.pump(const Duration(seconds: 7));
      await tester.pump(second);
      expect(paper, findsNothing);
      for (final leave in [() => state.goBukhTab(1), state.leaveBukh]) {
        leave();
        await tester.pump(second);
        await tester.pump(second);
        if (state.bukh) {
          state.goBukhTab(0);
        } else {
          state.enterBukh();
        }
        for (var i = 0; i < 10; i++) {
          await tester.pump(const Duration(milliseconds: 100));
          expect(paper, findsNothing);
        }
        expect(find.text('Та яллаа!'), findsOneWidget);
      }
      b.view = {...won(), 'nextRound': 6};
      await tester.pump(const Duration(seconds: 6));
      for (var i = 0; i < 3; i++) {
        await tester.pump(const Duration(milliseconds: 100));
      }
      expect(paper, findsOneWidget);
      await stop(tester);
    });

    testWidgets('"Яллаа!": унаж дуусна, товчинд саад болохгүй', (tester) async {
      final before = [win(1, 1)];
      final f = Follows([fol(tengis, before)]);
      final state = await pumpApp(tester, f.api, token: 't', motion: true);
      f.list = [
        fol(tengis, [...before, win(2, 2)]),
      ];
      await tester.pump(const Duration(seconds: 6));
      await until(tester, find.byType(WinnerScreen));
      await tester.pump(second);
      expect(paper, findsOneWidget);
      await tester.pump(const Duration(seconds: 6));
      await tester.pump(second);
      expect(paper, findsNothing);
      await tester.tap(find.text('Дараагийн барилдаан'));
      await tester.pump(second);
      await tester.pump(second);
      expect(state.tab, AppState.matchesTab);
      await stop(tester);
    });
  });

  group('жижиг хэсгүүд', () {
    testWidgets('товч: дарж байхад жижгэрнэ, тавихад буцна, дарсан нь саадгүй', (tester) async {
      var taps = 0;
      double scale() => tester.widget<AnimatedScale>(find.byType(AnimatedScale)).scale;
      for (final still in [false, true]) {
        await tester.pumpWidget(const SizedBox());
        await small(
          tester,
          still: still,
          Press(
            child: GestureDetector(behavior: HitTestBehavior.opaque, onTap: () => taps++, child: const SizedBox(width: 100, height: 50)),
          ),
        );
        final finger = await tester.startGesture(tester.getCenter(find.byType(Press)));
        await tester.pump();
        expect(scale(), still ? 1 : 0.97);
        await finger.up();
        await tester.pump();
        expect(scale(), 1);
        await tester.pump(second);
      }
      expect(taps, 2);
      // Гүйлгэвэл дарсан биш
      await small(tester, const Press(child: SizedBox(width: 100, height: 50, child: Text('A'))));
      final finger = await tester.startGesture(tester.getCenter(find.text('A')));
      await finger.moveBy(const Offset(0, 40));
      await tester.pump();
      expect(scale(), 1);
      await finger.up();
      await tester.pump(second);
    });

    testWidgets('алдаа: гарахдаа, бичвэр солигдоход сэгсэрнэ, дахин зурахад үгүй', (tester) async {
      Future<bool> moves(String text, {bool still = false}) async {
        await small(tester, still: still, Shake(text, child: const SizedBox(width: 100, height: 20)));
        final x = <double>{};
        for (var i = 0; i < 10; i++) {
          await tester.pump(const Duration(milliseconds: 40));
          x.add(tester.getTopLeft(find.byType(SizedBox)).dx);
        }
        expect(tester.getTopLeft(find.byType(SizedBox)).dx, 350);
        return x.length > 1;
      }

      expect(await moves('Нууц үг буруу'), isTrue);
      await tester.pump(const Duration(seconds: 3));
      expect(await moves('Нууц үг буруу'), isFalse);
      expect(await moves('Интернэт алга'), isTrue);
      await tester.pumpWidget(const SizedBox());
      expect(await moves('Нууц үг буруу', still: true), isFalse);
    });

    testWidgets('багана дүүрнэ; Reduce motion үед шууд дүүрэн', (tester) async {
      double width() => tester.getRect(find.byType(ColoredBox)).width;
      for (final still in [false, true]) {
        await tester.pumpWidget(const SizedBox());
        await small(
          tester,
          still: still,
          const Stage(
            child: SizedBox(
              width: 100,
              height: 10,
              child: Grow(delay: 100, child: ColoredBox(color: Color(0xFF000000))),
            ),
          ),
        );
        await tester.pump(const Duration(milliseconds: 1));
        await tester.pump(const Duration(milliseconds: 150));
        expect(width(), still ? 100 : inExclusiveRange(1, 99));
        await tester.pump(second);
        expect(width(), 100);
      }
    });

    testWidgets('"Дагах": дарахад үсэрнэ', (tester) async {
      double scale() => tester.widget<ScaleTransition>(find.byType(ScaleTransition)).scale.value;
      for (final (taps, less) in [(0, false), (1, true), (1, false)]) {
        await small(tester, PopWhen(on: false, again: taps, from: 0.8, child: const SizedBox(width: 50, height: 50)));
        expect(scale() < 1, less);
        await tester.pump();
        await tester.pump(second);
        expect(scale(), 1);
      }
    });

    testWidgets('8-аас хойших мөр илүү хүлээхгүй', (tester) async {
      expect([for (final i in [0, 1, 8, 9, 500]) Enter.rise(i, child: const SizedBox()).delay], [0, 50, 400, 400, 400]);
      expect(rising(const [Text('a'), SizedBox(height: 4), Tap(onTap: null, child: Text('b'))]).whereType<Enter>(), hasLength(2));
    });
  });
}
