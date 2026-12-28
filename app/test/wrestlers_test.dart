import 'dart:async';

import 'package:buh_app/screens/fan/wrestler_screen.dart';
import 'package:buh_app/widgets/ui.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'helpers.dart';

Future<void> stop(WidgetTester tester) => tester.pumpWidget(const SizedBox());

/// Хуудаслалт, хайлттай сервер
FakeApi listApi(List<Json> all) {
  final api = FakeApi(home());
  api.on('GET /wrestlers', (r) {
    final q = (r.url.queryParameters['q'] ?? '').toLowerCase(), page = int.parse(r.url.queryParameters['page']!);
    final limit = int.parse(r.url.queryParameters['limit']!);
    final found = all.where((w) => '${w['name']} ${w['aimag']}'.toLowerCase().contains(q)).toList();
    return {
      'items': found.skip((page - 1) * limit).take(limit).toList(),
      'total': found.length,
      'page': page,
      'pages': (found.length / limit).ceil(),
    };
  });
  return api;
}

final some = [tengis, burged, khasbaatar, undrakh, monhon];

Future<void> openTab(WidgetTester tester) async {
  await tester.tap(find.text('Бөхчүүд'));
  await tester.pumpAndSettle();
}

Json page(Json w, {bool empty = false}) => {
  ...w,
  if (!empty) ...{
    'sum': 'Тариалан',
    'club': 'Их Тал',
    'sportsCommittee': 'Тэнгэр',
    'birthYear': 1997,
    'age': 29,
    'height': 186,
    'weight': 128,
    'lastDate': '2026-12-28',
    'naadam': [
      {'year': 2026, 'rounds': 6, 'title': null},
      {
        'year': 2025,
        'rounds': 8,
        'title': {'id': 1, 'name': 'Улсын гарьд', 'level': 'uls'},
      },
    ],
    'titles': [
      {
        'id': 1,
        'year': 2025,
        'title': {'id': 1, 'name': 'Улсын гарьд', 'level': 'uls'},
      },
      {
        'id': 2,
        'year': 2023,
        'title': {'id': 2, 'name': 'Улсын заан', 'level': 'uls'},
      },
    ],
    'beatenToday': [
      {'id': 1, 'round': 4, 'opponent': chuluun, 'won': true},
    ],
    'now': {'state': 'advanced', 'round': 5, 'wins': 1, 'tournamentId': 1},
  },
  'season': empty ? {'year': 2026, 'bouts': 0, 'wins': 0, 'losses': 0} : {'year': 2026, 'bouts': 75, 'wins': 61, 'losses': 14},
};

void main() {
  group('жагсаалт', () {
    testWidgets('таб нээхэд л ачаална; хайлт нэг л хүсэлт; олдоогүй бол бүгдийг харах', (tester) async {
      final api = listApi(some);
      await pumpApp(tester, api);
      expect(api.count('GET /wrestlers'), 0);
      await openTab(tester);
      expect(api.count('GET /wrestlers'), 1);
      expect(find.text('Улсын гарьд'), findsOneWidget);
      expect(find.text('Дагах'), findsNWidgets(5));
      for (final part in ['з', 'за', 'зав']) {
        await tester.enterText(find.byType(EditableText), part);
        await tester.pump(const Duration(milliseconds: 100));
      }
      await tester.pumpAndSettle(const Duration(milliseconds: 400));
      expect(api.count('GET /wrestlers'), 2);
      expect(find.text('С.Бүргэдхүү'), findsOneWidget, reason: 'аймгаар');
      expect(find.text('Д.Тэнгисболд'), findsNothing);
      await tester.enterText(find.byType(EditableText), 'байхгүй');
      await tester.pumpAndSettle(const Duration(milliseconds: 400));
      expect(find.text('Бөх олдсонгүй'), findsOneWidget);
      await tester.tap(find.text('Бүх бөхийг харах'));
      await tester.pumpAndSettle();
      expect(find.text('Д.Тэнгисболд'), findsOneWidget);
      await stop(tester);
    });

    testWidgets('хоцорч ирсэн хариу шинэ хайлтыг дарахгүй', (tester) async {
      final api = listApi(some);
      final ok = api.routes['GET /wrestlers']!;
      final slow = Completer<void>();
      api.on('GET /wrestlers', (r) async {
        if (r.url.queryParameters['q'] == 'увс') await slow.future;
        return ok(r);
      });
      await pumpApp(tester, api);
      await openTab(tester);
      await tester.enterText(find.byType(EditableText), 'увс');
      await tester.pump(const Duration(milliseconds: 400));
      await tester.enterText(find.byType(EditableText), 'хэнтий');
      await tester.pumpAndSettle(const Duration(milliseconds: 400));
      slow.complete();
      await tester.pumpAndSettle();
      expect(find.text('Э.Мөнгөнхүү'), findsOneWidget);
      expect(find.text('Д.Тэнгисболд'), findsNothing);
      await stop(tester);
    });

    testWidgets('дараагийн хуудсууд доош гүйлгэхэд; алдаанд дахин оролдоно', (tester) async {
      final api = listApi([for (var i = 0; i < 120; i++) card(100 + i, 'Бөх $i')]);
      await pumpApp(tester, api);
      await openTab(tester);
      expect(api.count('GET /wrestlers'), 1);
      api.offline = true;
      final list = find.byType(Scrollable).last;
      await tester.scrollUntilVisible(find.text('Дахин оролдох'), 600, scrollable: list);
      expect(find.text('Бөх 49'), findsOneWidget, reason: 'эхний хуудас хэвээр');
      expect(find.text('Интернэт алга'), findsOneWidget);
      api.offline = false;
      await tester.tap(find.text('Дахин оролдох'));
      await tester.pumpAndSettle();
      await tester.scrollUntilVisible(find.text('Бөх 119'), 600, scrollable: list);
      expect(api.sent.where((r) => r.url.path.endsWith('/wrestlers')).map((r) => r.url.queryParameters['page']).toSet(), {'1', '2', '3'});
      await stop(tester);
    });

    testWidgets('ачаалж байна, интернэтгүй', (tester) async {
      final api = listApi(some);
      final wait = Completer<void>();
      final ok = api.routes['GET /wrestlers']!;
      api.on('GET /wrestlers', (r) async {
        await wait.future;
        return ok(r);
      });
      await pumpApp(tester, api);
      await tester.tap(find.text('Бөхчүүд'));
      await tester.pump();
      expect(find.text('Ачаалж байна…'), findsOneWidget);
      api.offline = true;
      wait.complete();
      await tester.pumpAndSettle();
      await tester.enterText(find.byType(EditableText), 'увс');
      await tester.pumpAndSettle(const Duration(milliseconds: 400));
      expect(find.text('Интернэт алга'), findsOneWidget);
      api.offline = false;
      await tester.tap(find.text('Дахин оролдох'));
      await tester.pumpAndSettle();
      expect(find.text('Д.Тэнгисболд'), findsOneWidget);
      await stop(tester);
    });
  });

  group('дагах', () {
    /// Сервер дагасныг хадгална
    FakeApi following(Set<int> saved) {
      final api = listApi(some);
      api
        ..on(
          'GET /me/follows',
          (_) => [
            for (final w in some)
              if (saved.contains(w['id'])) {...w, 'now': null},
          ],
        )
        ..on('POST /auth/login', (_) => {'token': 'new', 'user': <String, Object>{}});
      for (final w in some) {
        final id = w['id']! as int;
        api
          ..on('PUT /me/follows/$id', (_) {
            saved.add(id);
            return {'following': true};
          })
          ..on('DELETE /me/follows/$id', (_) {
            saved.remove(id);
            return {'following': false};
          });
      }
      return api;
    }

    testWidgets('дагах, болих, "Дагасан" шүүлт', (tester) async {
      final saved = {5};
      await pumpApp(tester, following(saved), token: 't');
      await openTab(tester);
      await tester.tap(find.text('Дагах').first); // С.Бүргэдхүү
      await tester.pumpAndSettle();
      expect(saved, {5, 2});
      await tester.tap(find.text('Дагасан').first); // шүүлтийн товч
      await tester.pumpAndSettle();
      expect(find.text('Дагах'), findsNothing);
      expect(find.text('С.Бүргэдхүү'), findsOneWidget);
      await tester.tap(find.bySemanticsLabel('С.Бүргэдхүү дагах'));
      await tester.pumpAndSettle();
      expect(saved, {5});
      expect(find.text('С.Бүргэдхүү'), findsNothing);
      await tester.tap(find.bySemanticsLabel('Д.Тэнгисболд дагах'));
      await tester.pumpAndSettle();
      expect(find.text('Та бөх дагаагүй байна'), findsOneWidget);
      await stop(tester);
    });

    testWidgets('интернэтгүй: товч буцаж, хэлнэ', (tester) async {
      final api = following({});
      await pumpApp(tester, api, token: 't');
      await openTab(tester);
      api.offline = true;
      await tester.tap(find.text('Дагах').first);
      await tester.pumpAndSettle();
      expect(find.text('Интернэт алга. Дахин оролдоно уу.'), findsOneWidget);
      expect(find.text('Дагах'), findsNWidgets(5));
      await stop(tester);
    });

    testWidgets('зочин: нэвтэрсний дараа дагаж, буцаж ирнэ', (tester) async {
      final saved = <int>{};
      await pumpApp(tester, following(saved));
      await openTab(tester);
      await tester.tap(find.text('Дагасан'));
      await tester.pumpAndSettle();
      expect(find.text('Дагасан бөхөө эндээс харна'), findsOneWidget);
      await tester.tap(find.text('Бүгд'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Дагах').first);
      await tester.pumpAndSettle();
      expect(saved, isEmpty);
      await tester.enterText(find.byType(EditableText).first, '88110001');
      await tester.enterText(find.byType(EditableText).last, 'password-1');
      await tester.tap(find.text('Нэвтрэх').last);
      await tester.pumpAndSettle();
      expect(saved, {5});
      expect(find.text('Дагах'), findsNWidgets(4));
      await stop(tester);
    });
  });

  group('бөхийн хуудас', () {
    testWidgets('хоёр өдрийн тэмцээний ялалтыг "Өнөөдөр" гэхгүй', (tester) async {
      await pumpApp(tester, listApi(some)..on('GET /wrestlers/5', (_) => {...page(tengis), 'onlyToday': false}));
      await openTab(tester);
      await tester.tap(find.text('Д.Тэнгисболд'));
      await tester.pumpAndSettle();
      await tester.scrollUntilVisible(find.text('Энэ тэмцээнд хэнийг ялсан бэ?'), 200, scrollable: find.byType(Scrollable).first);
      expect(find.textContaining('Өнөөдөр'), findsNothing);
      await stop(tester);
    });

    testWidgets('амжилт, намтар, өөр таб руу', (tester) async {
      final api = listApi(some)..on('GET /wrestlers/5', (_) => page(tengis));
      final state = await pumpApp(tester, api);
      await openTab(tester);
      await tester.tap(find.text('Д.Тэнгисболд'));
      await tester.pumpAndSettle();
      for (final text in ['Улсын гарьд, Увс', 'Энэ жил', '75', '61', '14', '2025', '8 давсан', 'Гарьд болсон']) {
        expect(find.text(text), findsOneWidget, reason: text);
      }
      await tester.scrollUntilVisible(find.text('Т.Чулуунхүү'), 200, scrollable: find.byType(Scrollable).first);
      expect(find.text('Өнөөдөр хэнийг ялсан бэ?'), findsOneWidget);
      await tester.drag(find.byType(Scrollable).first, const Offset(0, 900));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Намтар'));
      await tester.pumpAndSettle();
      expect(find.text('1997 он'), findsOneWidget);
      expect(find.text('Улсын заан'), findsOneWidget);
      await tester.scrollUntilVisible(find.text('Сүүлд барилдсан'), 200, scrollable: find.byType(Scrollable).first);
      expect(find.text('Өнөөдөр'), findsOneWidget);
      expect(find.text('Увс, Тариалан'), findsOneWidget);
      await tester.tap(find.text('Нүүр'));
      await tester.pumpAndSettle();
      expect(find.byType(WrestlerScreen), findsNothing);
      expect(state.tab, 0);
      await stop(tester);
    });

    testWidgets('мэдээлэлгүй бөх; хуучин жил', (tester) async {
      final api = listApi(some)..on('GET /wrestlers/5', (_) => page({...tengis, 'aimag': ''}, empty: true));
      await pumpApp(tester, api);
      await openTab(tester);
      await tester.tap(find.text('Д.Тэнгисболд'));
      await tester.pumpAndSettle();
      expect(find.text('Амжилтын мэдээлэл хараахан алга'), findsOneWidget);
      await tester.tap(find.text('Намтар'));
      await tester.pumpAndSettle();
      expect(find.text('Намтрын мэдээлэл хараахан алга'), findsOneWidget);
      await stop(tester);

      api.on(
        'GET /wrestlers/5',
        (_) => {
          ...page(tengis),
          'season': {'year': 2025, 'bouts': 3, 'wins': 2, 'losses': 1},
        },
      );
      await pumpApp(tester, api);
      await openTab(tester);
      await tester.tap(find.text('Д.Тэнгисболд'));
      await tester.pumpAndSettle();
      expect(find.text('2025 он'), findsOneWidget);
      expect(find.text('Энэ жил'), findsNothing);
      await stop(tester);
    });

    testWidgets('интернэтгүй: нэр, зураг нь гарсаар, дахин оролдоно; шинэчилж чадаагүй бол хуучин нь үлдэнэ', (tester) async {
      final api = listApi(some)..on('GET /wrestlers/5', (_) => page(tengis));
      await pumpApp(tester, api);
      await openTab(tester);
      api.offline = true;
      await tester.tap(find.text('Д.Тэнгисболд'));
      await tester.pumpAndSettle();
      expect(find.text('Улсын гарьд, Увс'), findsOneWidget);
      expect(find.text('Интернэт алга'), findsOneWidget);
      api.offline = false;
      await tester.tap(find.text('Дахин оролдох'));
      await tester.pumpAndSettle();
      expect(find.text('75'), findsOneWidget);
      api.offline = true;
      await tester.pump(const Duration(seconds: 15));
      await tester.pumpAndSettle();
      expect(find.text('75'), findsOneWidget);
      expect(find.byType(StaleLine), findsOneWidget);
      expect(find.text('Интернэт алга'), findsOneWidget);
      await stop(tester);
    });

    testWidgets('бөхийн хуудас нээлттэй үед нүүр ачаалахгүй', (tester) async {
      final api = listApi(some)..on('GET /home', (_) => home(live: live(live: [onNow])));
      api.on('GET /wrestlers/5', (_) => page(tengis));
      await pumpApp(tester, api);
      await openTab(tester);
      await tester.tap(find.text('Д.Тэнгисболд'));
      await tester.pumpAndSettle();
      final before = api.count('GET /home');
      await tester.pump(const Duration(seconds: 12));
      expect(api.count('GET /home'), before);
      await stop(tester);
    });
  });

  testWidgets('360 x1.3 багтана', (tester) async {
    final api = listApi([...some, card(50, 'Б.Хишигжаргалсайхан', title: 'Аймгийн харцага', aimag: 'Баян-Өлгий')])
      ..on('GET /wrestlers/5', (_) => page(tengis));
    await pumpApp(tester, api, size: const Size(360, 640), textScale: 1.3);
    await openTab(tester);
    await tester.drag(find.byType(Scrollable).last, const Offset(0, -400));
    await tester.pumpAndSettle();
    await tester.drag(find.byType(Scrollable).last, const Offset(0, 800));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Д.Тэнгисболд'));
    await tester.pumpAndSettle();
    for (final tab in ['Амжилт', 'Намтар']) {
      await tester.tap(find.text(tab));
      await tester.pumpAndSettle();
      await tester.drag(find.byType(Scrollable).first, const Offset(0, -900));
      await tester.pumpAndSettle();
      await tester.drag(find.byType(Scrollable).first, const Offset(0, 2000));
      await tester.pumpAndSettle();
    }
    expect(tester.takeException(), null);
    await stop(tester);
  });
}
