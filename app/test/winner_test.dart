import 'dart:async';

import 'package:buh_app/screens/fan/winner_screen.dart';
import 'package:buh_app/screens/login_screen.dart';
import 'package:buh_app/state.dart';
import 'package:buh_app/widgets/ui.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'helpers.dart';
import 'login_test.dart' show accountApi, field, stop, tap;

Json win(int matchId, int round, {bool last = false, String at = '2026-12-28T04:08:00Z', bool today = true}) => {
  'count': round,
  'onlyToday': today,
  'matchId': matchId,
  'round': round,
  'final': last,
  'finishedAt': at,
};
Json fol(Json w, List<Json> wins, {String state = 'advanced'}) => {
  ...w,
  'now': {'state': state, 'round': 5, 'wins': wins.length},
  'wins': wins,
};

/// Дагасан бөхийн жагсаалтыг тестийн дундуур сольж болно
class Follows {
  List<Json> list;
  final FakeApi api;
  Follows(this.list, {Json? homeData}) : api = homeData == null ? accountApi() : FakeApi(homeData) {
    api.on('GET /me/follows', (_) => list);
    api.on('POST /auth/login', (_) => {'token': 'new'});
  }
}

final shown = find.byType(WinnerScreen);
Finder winner(String name) => find.descendant(of: shown, matching: find.text(name));

/// Дараагийн шинэчлэлт (5 секунд тутам) ба дэлгэц гарах анимаци
Future<void> next(WidgetTester tester, [int seconds = 6]) async {
  await tester.pump(Duration(seconds: seconds));
  await tester.pumpAndSettle();
}

Future<void> lifecycle(WidgetTester tester, List<AppLifecycleState> states) async {
  for (final s in states) {
    tester.binding.handleAppLifecycleStateChanged(s);
  }
  await tester.pumpAndSettle();
}

void main() {
  final before = [win(1, 1), win(2, 2), win(3, 3)];
  final after = [...before, win(4, 4)];

  testWidgets('дагасан бөх ялахад гарна: дараагийн даваа, хэд дэх ялалт; нэг барилдаанд нэг л удаа; товч нь Барилдаан руу', (tester) async {
    final f = Follows([fol(tengis, before)]);
    final state = await pumpApp(tester, f.api, token: 't');
    await next(tester);
    expect(shown, findsNothing, reason: 'апп нээхээс өмнөх ялалт');
    f.list = [fol(tengis, after)];
    await next(tester);
    expect(winner('Д.Тэнгисболд'), findsOneWidget);
    expect(find.text('Яллаа!'), findsOneWidget);
    expect(find.text('5-р даваанд гарлаа'), findsOneWidget);
    expect(find.text('Өнөөдөр 4 дэх ялалт'), findsOneWidget);
    await tester.tap(find.text('Дараагийн барилдаан'));
    await tester.pumpAndSettle();
    expect(shown, findsNothing);
    expect((state.tab, state.showResults), (AppState.matchesTab, false));
    await next(tester, 20);
    expect(shown, findsNothing);
    await stop(tester);
  });

  testWidgets('хоёр өдрийн тэмцээн: "Энэ тэмцээнд", хэд дэхийг сервер хэлсэнээр', (tester) async {
    final f = Follows([fol(tengis, const [])]);
    await pumpApp(tester, f.api, token: 't');
    await next(tester);
    f.list = [
      fol(tengis, [win(8, 7, today: false)]),
    ];
    await next(tester);
    expect(find.text('Энэ тэмцээнд 7 дахь ялалт'), findsOneWidget);
    expect(find.textContaining('Өнөөдөр'), findsNothing);
    await stop(tester);
  });

  for (final tab in ['Бөхчүүд', 'Чансаа']) {
    testWidgets('$tab хуудас дээр байхад ч гарна', (tester) async {
      final f = Follows([fol(tengis, before)]);
      await pumpApp(tester, f.api, token: 't');
      await openPage(tester, tab);
      f.list = [fol(tengis, after)];
      await next(tester);
      expect(shown, findsOneWidget);
      await tester.tap(find.bySemanticsLabel('Хаах'));
      await tester.pumpAndSettle();
      expect(shown, findsNothing);
      await stop(tester);
    });
  }

  testWidgets('нэвтэрмэгц, шинээр дагамагц хуучин ялалт гарахгүй', (tester) async {
    final f = Follows([fol(tengis, after)]);
    await pumpApp(tester, f.api);
    await tester.tap(meTab);
    await tester.pumpAndSettle();
    await tester.enterText(field('Утасны дугаар'), '88110001');
    await tester.enterText(field('Нууц үг'), 'password-1');
    await tap(tester, 'Нэвтрэх');
    await next(tester, 16);
    expect(shown, findsNothing);
    f.list = [
      fol(tengis, after),
      fol(monhon, [win(9, 1)]),
    ];
    await next(tester, 16);
    expect(shown, findsNothing);
    await stop(tester);
  });

  testWidgets('апп ард байх хугацаанд ялсан бол буцаж ирэхэд гарахгүй, дараагийнх нь гарна', (tester) async {
    final f = Follows([fol(tengis, before)]);
    await pumpApp(tester, f.api, token: 't');
    await lifecycle(tester, [AppLifecycleState.inactive, AppLifecycleState.hidden, AppLifecycleState.paused]);
    f.list = [fol(tengis, after)];
    await lifecycle(tester, [AppLifecycleState.hidden, AppLifecycleState.inactive, AppLifecycleState.resumed]);
    await next(tester);
    expect(shown, findsNothing);
    f.list = [
      fol(tengis, [...after, win(5, 5)]),
    ];
    await next(tester);
    expect(find.text('6-р даваанд гарлаа'), findsOneWidget);
    await stop(tester);
  });

  testWidgets('ард орохоос өмнө илгээсэн хоцорсон хариу хуучин ялалтыг шинэ болгож харуулахгүй', (tester) async {
    final f = Follows([fol(tengis, before)]);
    await pumpApp(tester, f.api, token: 't');
    final slow = Completer<void>(), old = f.list;
    f.api.on('GET /me/follows', (_) async {
      await slow.future;
      return old;
    });
    await tester.pump(const Duration(seconds: 6));
    await lifecycle(tester, [AppLifecycleState.inactive, AppLifecycleState.hidden, AppLifecycleState.paused]);
    f.list = [fol(tengis, after)];
    f.api.on('GET /me/follows', (_) => f.list);
    await lifecycle(tester, [AppLifecycleState.hidden, AppLifecycleState.inactive, AppLifecycleState.resumed]);
    slow.complete();
    await next(tester, 12);
    expect(shown, findsNothing);
    await stop(tester);
  });

  testWidgets('интернэт удаан тасраад эргэж ирэхэд 5 минутаас өмнөх ялалт гарахгүй', (tester) async {
    final f = Follows([fol(tengis, before)]);
    await pumpApp(tester, f.api, token: 't');
    f.list = [
      fol(tengis, [...before, win(4, 4, at: '2026-12-28T04:02:00Z')]),
    ];
    await next(tester);
    expect(shown, findsNothing);
    await stop(tester);
  });

  testWidgets('хоёр бөх зэрэг ялбал ээлжлэн, эрт ялсан нь эхэнд', (tester) async {
    final f = Follows([fol(tengis, before), fol(monhon, [])]);
    await pumpApp(tester, f.api, token: 't');
    f.list = [
      fol(tengis, [...before, win(4, 4, at: '2026-12-28T04:08:20Z')]),
      fol(monhon, [win(8, 4, at: '2026-12-28T04:08:10Z')]),
    ];
    await next(tester);
    expect(winner('Э.Мөнгөнхүү'), findsOneWidget);
    expect(shown, findsOneWidget);
    await tester.tap(find.bySemanticsLabel('Хаах'));
    await tester.pumpAndSettle();
    expect(winner('Д.Тэнгисболд'), findsOneWidget);
    expect(shown, findsOneWidget);
    await tester.tap(find.bySemanticsLabel('Хаах'));
    await tester.pumpAndSettle();
    expect(shown, findsNothing);
    await stop(tester);
  });

  testWidgets('бичиж байхад саад болохгүй, бичиж дуусахад гарна', (tester) async {
    final f = Follows([fol(tengis, before)]);
    f.api.on(
      'GET /wrestlers',
      (_) => {
        'items': [tengis],
        'page': 1,
        'pages': 1,
        'total': 1,
      },
    );
    await pumpApp(tester, f.api, token: 't');
    await openPage(tester, 'Бөхчүүд');
    await tester.showKeyboard(find.byType(EditableText));
    tester.view.viewInsets = const FakeViewPadding(bottom: 300);
    await tester.enterText(find.byType(EditableText), 'бат');
    f.list = [fol(tengis, after)];
    await next(tester, 30);
    expect(shown, findsNothing, reason: 'гар нээлттэй');
    tester.view.viewInsets = FakeViewPadding.zero;
    await next(tester, 1);
    expect(shown, findsOneWidget, reason: 'гар хаагдсан ч талбар фокустой үлддэг');
    await stop(tester);
  });

  testWidgets('дэлгэцийн гаргүй (гадаад гар) бичихэд ч: сүүлд бичсэнээс 10 секунд', (tester) async {
    final f = Follows([fol(tengis, before)]);
    f.api.on(
      'GET /wrestlers',
      (_) => {
        'items': [tengis],
        'page': 1,
        'pages': 1,
        'total': 1,
      },
    );
    await pumpApp(tester, f.api, token: 't');
    await openPage(tester, 'Бөхчүүд');
    await tester.showKeyboard(find.byType(EditableText));
    f.list = [fol(tengis, after)];
    for (final t in ['б', 'ба', 'бат']) {
      await tester.enterText(find.byType(EditableText), t);
      await next(tester, 6);
      expect(shown, findsNothing);
    }
    await next(tester, 6);
    expect(shown, findsOneWidget);
    await stop(tester);
  });

  testWidgets('"Би бөх" дээр гарахгүй, дээр нь цонх нээлттэй байсан ч; гармагц гарна', (tester) async {
    final f = Follows([fol(tengis, before)]);
    await pumpApp(tester, f.api, token: 't');
    await tester.tap(meTab);
    await tester.pumpAndSettle();
    await tap(tester, 'Би бөх');
    f.list = [fol(tengis, after)];
    await tap(tester, 'Аймгаа сонгоно уу');
    await next(tester, 16);
    expect(shown, findsNothing);
    await tester.tap(find.bySemanticsLabel('Хаах'));
    await next(tester, 6);
    expect(shown, findsNothing);
    await tester.tap(find.bySemanticsLabel('Буцах'));
    await tester.pumpAndSettle();
    expect(shown, findsOneWidget);
    await stop(tester);
  });

  testWidgets('нэвтрэх дэлгэц дээр гарахгүй', (tester) async {
    final f = Follows([fol(tengis, before)]);
    final state = await pumpApp(tester, f.api, token: 't');
    // Нэвтрэлт дуусаад дэлгэц нь хаагдаагүй байх агшин
    unawaited(tester.state<NavigatorState>(find.byType(Navigator).first).push<bool>(LoginScreen.route()));
    await tester.pumpAndSettle();
    expect(state.loggedIn, isTrue);
    f.list = [fol(tengis, after)];
    await next(tester, 12);
    expect(shown, findsNothing);
    await stop(tester);
  });

  testWidgets('нээлттэй байхад дүн буцаагдвал хаагдана, дахин орвол дахин гарахгүй', (tester) async {
    final f = Follows([fol(tengis, before)]);
    await pumpApp(tester, f.api, token: 't');
    f.list = [fol(tengis, after)];
    await next(tester);
    expect(shown, findsOneWidget);
    f.list = [fol(tengis, before, state: 'live')];
    await next(tester);
    expect(shown, findsNothing);
    f.list = [fol(tengis, after)];
    await next(tester);
    expect(shown, findsNothing);
    await stop(tester);
  });

  testWidgets('хүлээж байхад буцаагдсан ялалт гарахгүй; буруу дүнг зассан бол зөв ялагч гарна', (tester) async {
    final f = Follows([fol(tengis, before), fol(monhon, [])]);
    await pumpApp(tester, f.api, token: 't');
    f.list = [
      fol(tengis, [...before, win(4, 4)]),
      fol(monhon, [win(8, 4, at: '2026-12-28T04:08:10Z')]),
    ];
    await next(tester);
    expect(winner('Д.Тэнгисболд'), findsOneWidget);
    f.list = [
      fol(tengis, [...before, win(4, 4)]),
      fol(monhon, [], state: 'out'),
    ];
    await next(tester);
    // Дараагийн хариу удаан: хаасны дараа түүнийг хүлээхгүйгээр зөв байх ёстой
    final slow = Completer<void>();
    f.api.on('GET /me/follows', (_) async {
      await slow.future;
      return f.list;
    });
    await tester.tap(find.bySemanticsLabel('Хаах'));
    await tester.pumpAndSettle();
    expect(shown, findsNothing);
    slow.complete();
    await tester.pumpAndSettle();
    expect(shown, findsNothing);
    f.list = [
      fol(tengis, before, state: 'out'),
      fol(monhon, [win(4, 4)]),
    ];
    await next(tester);
    expect(winner('Э.Мөнгөнхүү'), findsOneWidget);
    await stop(tester);
  });

  testWidgets('финал: дараагийн даваа биш, түрүүлсэн гэж хэлнэ; тэмцээн дуусахад нээлттэй хэвээр', (tester) async {
    final five = [...after, win(5, 5)];
    final f = Follows([fol(tengis, five)]);
    final state = await pumpApp(tester, f.api, token: 't');
    final all = [...five, win(6, 6, last: true)];
    f.list = [fol(tengis, all)];
    await next(tester);
    expect(find.text('Түрүүллээ!'), findsOneWidget);
    expect(find.text('Тэмцээний түрүү бөх боллоо'), findsOneWidget);
    expect(find.textContaining('даваанд гарлаа'), findsNothing);
    expect(find.text('Дараагийн барилдаан'), findsNothing);
    expect(find.text('Өнөөдөр 6 дахь ялалт'), findsOneWidget);
    f.list = [
      {...fol(tengis, all), 'now': null},
    ];
    await next(tester);
    expect(shown, findsOneWidget);
    await tester.tap(find.text('Тэмцээний дүн'));
    await tester.pumpAndSettle();
    expect((state.tab, state.showResults), (AppState.matchesTab, true));
    await stop(tester);
  });

  testWidgets('Нүүр дээр ажиглалт нэмэлт хүсэлт явуулахгүй; дагадаг бөхгүй бол огт асуухгүй', (tester) async {
    final f = Follows([fol(tengis, before)], homeData: home(live: live()));
    await pumpApp(tester, f.api, token: 't');
    for (var i = 0; i < 6; i++) {
      await next(tester, 5);
    }
    expect(f.api.count('GET /me/follows'), f.api.count('GET /home'));
    expect(f.api.count('GET /home'), inInclusiveRange(6, 8));
    await openPage(tester, 'Чансаа');
    f.list = [];
    await next(tester, 10);
    final sent = f.api.count('GET /me/follows');
    await next(tester, 120);
    expect(f.api.count('GET /me/follows'), sent);
    await stop(tester);
  });

  testWidgets('гарахад нээлттэй дэлгэц хаагдана', (tester) async {
    final f = Follows([fol(tengis, before)]);
    final state = await pumpApp(tester, f.api, token: 't');
    f.list = [fol(tengis, after)];
    await next(tester);
    expect(shown, findsOneWidget);
    await state.logout();
    await tester.pumpAndSettle();
    expect(shown, findsNothing);
    await stop(tester);
  });

  testWidgets('анимаци: зураг томорч гарна; Reduce motion үед шууд', (tester) async {
    double scale() => tester
        .widget<ScaleTransition>(
          find
              .ancestor(
                of: find.descendant(of: shown, matching: find.byType(Avatar)),
                matching: find.byType(ScaleTransition),
              )
              .first,
        )
        .scale
        .value;
    for (final still in [false, true]) {
      final f = Follows([fol(tengis, before)]);
      await pumpApp(tester, f.api, token: 't');
      tester.platformDispatcher.accessibilityFeaturesTestValue = FakeAccessibilityFeatures(disableAnimations: still);
      await tester.pump(const Duration(milliseconds: 100));
      f.list = [fol(tengis, after)];
      await tester.pump(const Duration(seconds: 6));
      await tester.pump();
      await tester.pump();
      expect(shown, findsOneWidget);
      expect(scale(), still ? 1.0 : lessThan(1));
      await tester.pump(const Duration(seconds: 1));
      expect(scale(), 1.0);
      await stop(tester);
    }
  });

  testWidgets('зураг 390-д 270, намхан утсанд багасаж, цагаан хайрцаг товчноос зайтай', (tester) async {
    for (final (size, photo) in [(const Size(390, 844), 270.0), (const Size(360, 640), null)]) {
      final f = Follows([fol(tengis, before)]);
      await pumpApp(tester, f.api, token: 't', size: size);
      f.list = [fol(tengis, after)];
      await next(tester);
      final avatar = tester.getSize(find.descendant(of: shown, matching: find.byType(Avatar))).height;
      expect(avatar, photo ?? inInclusiveRange(150, 200));
      final box = find.ancestor(of: find.text('Өнөөдөр 4 дэх ялалт'), matching: find.byType(Container)).first;
      final button = find.ancestor(of: find.text('Дараагийн барилдаан'), matching: find.byType(BigButton));
      expect(tester.getTopLeft(button).dy - tester.getBottomLeft(box).dy, greaterThanOrEqualTo(14));
      await stop(tester);
    }
  });

  testWidgets('360 x1.3: бүгд багтана, товч дарагдана', (tester) async {
    for (final last in [false, true]) {
      final f = Follows([fol(undrakh, before)]);
      await pumpApp(tester, f.api, token: 't', size: const Size(360, 640), textScale: 1.3);
      f.list = [
        fol(undrakh, [...before, win(4, 4, last: last)]),
      ];
      await next(tester);
      expect(shown, findsOneWidget);
      expect(tester.takeException(), isNull);
      await tap(tester, last ? 'Тэмцээний дүн' : 'Дараагийн барилдаан');
      expect(shown, findsNothing);
      await stop(tester);
    }
  });
}
