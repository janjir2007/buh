import 'package:buh_app/screens/fan/ranking_screen.dart';
import 'package:buh_app/screens/fan/wrestler_screen.dart';
import 'package:buh_app/screens/fan/wrestlers_screen.dart';
import 'package:buh_app/screens/login_screen.dart';
import 'package:buh_app/state.dart';
import 'package:buh_app/widgets/motion.dart';
import 'package:buh_app/widgets/nav_bar.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'helpers.dart';
import 'login_test.dart' show accountApi, field, person, stop, tap;

const labels = ['Нүүр', 'Барилдаан', 'Алтан цом', 'Тасалбар', 'Би'];
const soon = 'Удахгүй нээгдэнэ';

FakeApi navApi() => accountApi()
  ..on(
    'GET /me/follows',
    (_) => [
      {...tengis, 'now': null},
    ],
  )
  ..on('POST /auth/login', (_) => {'token': 'new', 'user': person});

Finder tabItem(String label) => find.descendant(of: find.byType(NavBar), matching: find.text(label));

Future<void> go(WidgetTester tester, String label) async {
  await tester.tap(tabItem(label));
  await tester.pumpAndSettle();
}

/// Идэвхтэй табын нэр
String? active(WidgetTester tester) {
  final bar = tester.widget<NavBar>(find.byType(NavBar));
  return bar.tab == null ? null : bar.tabs[bar.tab!].label;
}

Future<void> systemBack(WidgetTester tester) async {
  await tester.binding.handlePopRoute();
  await tester.pumpAndSettle();
}

Future<void> signIn(WidgetTester tester) async {
  await tester.enterText(field('Утасны дугаар'), '88110001');
  await tester.enterText(field('Нууц үг'), 'password-1');
  await tap(tester, 'Нэвтрэх');
}

void main() {
  testWidgets('үзэгчийн 5 таб дарааллаараа, бүгд нээгдэнэ', (tester) async {
    final state = await pumpApp(tester, navApi(), token: 't');
    expect([for (final t in fanTabs) t.label], labels);
    final x = [for (final l in labels) tester.getCenter(tabItem(l)).dx];
    expect(x, [...x]..sort());
    expect(x[2], closeTo(195, 1), reason: 'цом яг голд');
    for (final (i, l) in labels.indexed) {
      await go(tester, l);
      expect((state.tab, active(tester)), (i, l));
      expect(find.text(soon), l == 'Алтан цом' || l == 'Тасалбар' ? findsOneWidget : findsNothing, reason: l);
    }
    await stop(tester);
  });

  testWidgets('цомын цэснээс дээш цухуйсан хэсэг ч дарагдана', (tester) async {
    final state = await pumpApp(tester, navApi());
    final top = tester.getTopLeft(find.byType(NavBar)).dy;
    await tester.tapAt(Offset(195, top - 15));
    await tester.pumpAndSettle();
    expect(state.tab, AppState.cupTab);
    await stop(tester);
  });

  for (final (label, page) in [('Бөхчүүд', WrestlersScreen), ('Чансаа', RankingScreen)]) {
    testWidgets('$label: нүүрнээс нээгдэж, цэс нь Нүүр дээр хэвээр, буцаж болно', (tester) async {
      await pumpApp(tester, navApi());
      expect(tabItem(label), findsNothing);
      await openPage(tester, label);
      expect(find.byType(page), findsOneWidget);
      expect(active(tester), 'Нүүр');
      await tester.tap(find.bySemanticsLabel('Буцах'));
      await tester.pumpAndSettle();
      expect(find.byType(page), findsNothing);
      await openPage(tester, label);
      await systemBack(tester);
      expect(find.byType(page), findsNothing);
      await openPage(tester, label);
      await go(tester, 'Барилдаан');
      expect(find.byType(page), findsNothing);
      expect(active(tester), 'Барилдаан');
      await stop(tester);
    });
  }

  testWidgets('нүүр ачаалагдаагүй байсан ч Бөхчүүд нээгдэнэ', (tester) async {
    await pumpApp(tester, navApi()..offline = true);
    expect(find.text('Интернэт алга'), findsOneWidget);
    await openPage(tester, 'Бөхчүүд');
    expect(find.byType(WrestlersScreen), findsOneWidget);
    await stop(tester);
  });

  testWidgets('Android-ийн буцах: дэд хуудас → таб → Нүүр → гарах; бөхийн хуудас ирсэн табтайгаа', (tester) async {
    final calls = <String>[];
    tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(SystemChannels.platform, (c) async {
      calls.add(c.method);
      return null;
    });
    addTearDown(() => tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(SystemChannels.platform, null));
    final state = await pumpApp(tester, navApi(), token: 't');
    await go(tester, 'Би');
    await tap(tester, 'Д.Тэнгисболд');
    expect(find.byType(WrestlerScreen), findsOneWidget);
    expect(active(tester), 'Би');
    await systemBack(tester);
    expect(find.byType(WrestlerScreen), findsNothing);
    expect(state.tab, AppState.meTab);
    await systemBack(tester);
    expect(state.tab, AppState.homeTab);
    expect(calls, isNot(contains('SystemNavigator.pop')));
    await systemBack(tester);
    expect(calls, contains('SystemNavigator.pop'));
    await stop(tester);
  });

  group('"Би" зочинд', () {
    testWidgets('нэвтрэх нээгдэнэ; болиход байсан табдаа; нэвтэрсний дараа "Би"', (tester) async {
      final state = await pumpApp(tester, navApi());
      await go(tester, 'Тасалбар');
      await go(tester, 'Би');
      expect(find.byType(LoginScreen), findsOneWidget);
      await tap(tester, 'Алгасах');
      expect(find.byType(LoginScreen), findsNothing);
      expect(active(tester), 'Тасалбар');
      await go(tester, 'Би');
      await signIn(tester);
      expect(state.tab, AppState.meTab);
      expect(find.text('Тэмүүлэн'), findsOneWidget);
      await stop(tester);
    });

    testWidgets('дэд хуудаснаас болиход тэндээ үлдэнэ', (tester) async {
      await pumpApp(tester, navApi());
      await openPage(tester, 'Бөхчүүд');
      await go(tester, 'Би');
      await tap(tester, 'Алгасах');
      expect(find.byType(WrestlersScreen), findsOneWidget);
      await stop(tester);
    });

    testWidgets('бөх нэвтэрвэл бөхийн хэсэг нь', (tester) async {
      final bukh = {...person, 'wrestler': khasbaatar};
      final api = navApi()
        ..on('GET /me', (_) => bukh)
        ..on('POST /auth/login', (_) => {'token': 'new', 'user': bukh});
      final state = await pumpApp(tester, api);
      await go(tester, 'Би');
      await signIn(tester);
      expect(state.bukh, isTrue);
      expect([for (final t in tester.widget<NavBar>(find.byType(NavBar)).tabs) t.label], ['Нүүр', 'Тэмцээн', 'Би']);
      expect(find.byType(Shine), findsNothing, reason: 'бөхийн цэсэнд цом байхгүй');
      await stop(tester);
    });

    testWidgets('нэвтрэлтийн хугацаа дуусахад Нүүр рүү, өмнөх хүний мэдээлэлгүй', (tester) async {
      final api = navApi();
      final state = await pumpApp(tester, api, token: 't');
      await go(tester, 'Би');
      expect(find.text('Тэмүүлэн'), findsOneWidget);
      api.on('GET /me', (_) => const Reply(401, {'message': 'x'}));
      await tester.pump(const Duration(seconds: 16));
      await tester.pumpAndSettle();
      expect((state.loggedIn, state.tab), (false, AppState.homeTab));
      expect(find.text('Тэмүүлэн', skipOffstage: false), findsNothing);
      await stop(tester);
    });
  });

  for (final scale in [1.0, 1.3]) {
    testWidgets('360x640 x$scale: 5 таб багтана', (tester) async {
      await pumpApp(tester, navApi(), token: 't', size: const Size(360, 640), textScale: scale);
      for (final l in labels) {
        await go(tester, l);
        final bar = tester.getRect(find.byType(NavBar));
        for (final x in labels) {
          final r = tester.getRect(tabItem(x));
          expect(bar.contains(r.topLeft) && bar.contains(r.bottomRight), isTrue, reason: x);
        }
        for (var i = 1; i < labels.length; i++) {
          final gap = tester.getRect(tabItem(labels[i])).left - tester.getRect(tabItem(labels[i - 1])).right;
          expect(gap, greaterThanOrEqualTo(4.9), reason: '${labels[i - 1]} | ${labels[i]}');
        }
      }
      expect(tester.takeException(), isNull);
      await stop(tester);
    });
  }

  group('хөдөлгөөн', () {
    testWidgets('"Интернэт алга" мөр хөдөлгөөнтэй, хөдөлгөөнгүй аль алинд нь гарч, арилна', (tester) async {
      for (final motion in [true, false]) {
        final api = FakeApi(home(live: live(live: [onNow])));
        await pumpApp(tester, api, motion: motion);
        for (final offline in [true, false]) {
          api.offline = offline;
          await tester.pump(const Duration(seconds: 6));
          for (var i = 0; i < 5; i++) {
            await tester.pump(const Duration(milliseconds: 100));
          }
          expect(find.text('Интернэт алга'), offline ? findsOneWidget : findsNothing);
          expect(tester.takeException(), isNull);
        }
        await stop(tester);
      }
    });

    final band = find.descendant(of: find.byType(Shine), matching: find.byType(Transform));

    testWidgets('цом 5 секунд тутам нэг гялбана', (tester) async {
      await pumpApp(tester, navApi(), motion: true, settle: false);
      await tester.pump(const Duration(milliseconds: 100));
      expect(band, findsNothing);
      await tester.pump(const Duration(seconds: 1));
      await tester.pump(const Duration(milliseconds: 300));
      expect(band, findsOneWidget);
      await tester.pump(const Duration(seconds: 1));
      await tester.pump();
      expect(band, findsNothing);
      await tester.pump(const Duration(seconds: 4));
      await tester.pump(const Duration(milliseconds: 300));
      expect(band, findsOneWidget);
      await stop(tester);
    });

    testWidgets('сонгосон таб томорч гарна; Reduce motion үед шууд, гялбахгүй', (tester) async {
      double scale() => tester
          .widget<ScaleTransition>(
            find.descendant(
              of: find.byWidgetPredicate((w) => w is PopWhen && w.on),
              matching: find.byType(ScaleTransition),
            ),
          )
          .scale
          .value;
      for (final motion in [true, false]) {
        await pumpApp(tester, navApi(), motion: motion);
        await tester.tap(tabItem('Тасалбар'));
        await tester.pump();
        expect(scale(), motion ? lessThan(1) : 1.0);
        await tester.pump(const Duration(seconds: 1));
        expect(scale(), 1.0);
        if (!motion) {
          for (var i = 0; i < 30; i++) {
            await tester.pump(const Duration(milliseconds: 200));
            expect(band, findsNothing);
          }
        }
        await stop(tester);
      }
    });
  });
}
