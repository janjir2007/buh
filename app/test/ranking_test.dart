import 'dart:async';

import 'package:buh_app/screens/fan/wrestler_screen.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'helpers.dart';

Future<void> stop(WidgetTester tester) => tester.pumpWidget(const SizedBox());

Json row(int rank, int id, String name, int total, {String title = 'Улсын начин'}) => {
  'rank': rank,
  'wrestler': card(id, name, title: title),
  'total': total,
};

final top = [
  row(1, 5, 'Д.Тэнгисболд', 4300),
  row(2, 7, 'Л.Нарансүх', 3200),
  row(3, 8, 'Г.Сүлдбаатар', 2800),
  row(4, 1, 'Э.Мөнгөнхүү', 2200),
  row(4, 2, 'С.Бүргэдхүү', 2200),
  row(6, 3, 'Ж.Хасбаатар', 1500),
];

Json ranking(List<Json> items, {int year = 2026, int currentYear = 2026, int page = 1, int pages = 1}) => {
  'year': year,
  'currentYear': currentYear,
  'items': items,
  'total': items.length,
  'page': page,
  'limit': 50,
  'pages': pages,
};

final rules = [
  {
    'id': 1,
    'name': 'Улс, аймгийн цолтой бөхийн барилдаан',
    'participationBonus': 50,
    'firstPaidRound': 1,
    'totalByRoundsWon': {'1': 100, '2': 150, '3': 250, '4': 350, '5': 450, '6': 650, '7': 1050, '8': 1550, '9': 2050, '10': 2550},
  },
  {
    'id': 4,
    'name': 'Сумын цолтой бөхийн барилдаан',
    'participationBonus': 0,
    'firstPaidRound': 4,
    'totalByRoundsWon': {'4': 30, '5': 60, '6': 120, '7': 180, '8': 240, '9': 300, '10': 400},
  },
];

FakeApi rankApi([Json? reply]) => FakeApi(home())
  ..on('GET /ranking', (_) => reply ?? ranking(top))
  ..on('GET /point-rules', (_) => rules)
  ..on(
    'GET /wrestlers/1/points',
    (_) => {
      'year': 2026,
      'items': [
        {'date': '2026-11-14', 'points': 650, 'tournament': 'Намрын цом'},
        {'date': '2026-12-06', 'points': 1550, 'tournament': null},
      ],
    },
  );

Future<void> openTab(WidgetTester tester) async {
  await openPage(tester, 'Чансаа');
}

void main() {
  testWidgets('эхний гурав тавцан дээр, тэнцсэн нь ижил байр; хуудас нээхэд л ачаална', (tester) async {
    final api = rankApi();
    await pumpApp(tester, api);
    expect(api.count('GET /ranking'), 0);
    await openTab(tester);
    expect(api.count('GET /ranking'), 1);
    expect(find.text('4300 оноо'), findsOneWidget);
    expect(find.text('4'), findsNWidgets(2));
    expect(find.text('6'), findsOneWidget);
    expect(find.text('5'), findsNothing);
    expect(find.text('Л.Нарансүх'), findsOneWidget, reason: 'тавцан дээрх бөх жагсаалтад давтагдахгүй');
    final first = tester.getTopLeft(find.text('4300 оноо')).dy, second = tester.getTopLeft(find.text('3200 оноо')).dy;
    expect(first, lessThan(second));
    await stop(tester);
  });

  testWidgets('мөр нээхэд л онооны түүх, дахин нээхэд дахин ачаалахгүй', (tester) async {
    final api = rankApi();
    await pumpApp(tester, api);
    await openTab(tester);
    await tester.tap(find.text('Э.Мөнгөнхүү'));
    await tester.pumpAndSettle();
    expect(find.text('+650'), findsOneWidget);
    expect(find.text('11/14'), findsOneWidget);
    expect(api.sent.last.url.queryParameters['year'], '2026');
    await tester.tap(find.text('Э.Мөнгөнхүү'));
    await tester.pumpAndSettle();
    expect(find.text('+650'), findsNothing);
    await tester.tap(find.text('Э.Мөнгөнхүү'));
    await tester.pumpAndSettle();
    expect(find.text('+650'), findsOneWidget);
    expect(api.count('GET /wrestlers/1/points'), 1);
    await stop(tester);
  });

  testWidgets('нээлттэй мөрөнд "Бөхийн хуудас" холбоос тэр бөхийн хуудсыг нээнэ', (tester) async {
    final api = rankApi()
      ..on(
        'GET /wrestlers/1',
        (_) => {
          ...monhon,
          'season': {'year': 2026, 'bouts': 0, 'wins': 0, 'losses': 0},
        },
      );
    await pumpApp(tester, api);
    await openTab(tester);
    expect(find.text('Бөхийн хуудас'), findsNothing);
    await tester.tap(find.text('Э.Мөнгөнхүү'));
    await tester.pumpAndSettle();
    expect(find.text('+650'), findsOneWidget);
    await tester.tap(find.text('Бөхийн хуудас'));
    await tester.pumpAndSettle();
    expect(find.byType(WrestlerScreen), findsOneWidget);
    expect(api.count('GET /wrestlers/1'), 1);
    await stop(tester);
  });

  testWidgets('түүх ачаалахад интернэтгүй бол мөрөнд нь хэлээд дахин оролдоно', (tester) async {
    final api = rankApi();
    await pumpApp(tester, api);
    await openTab(tester);
    api.offline = true;
    await tester.tap(find.text('Э.Мөнгөнхүү'));
    await tester.pumpAndSettle();
    expect(find.text('Интернэт алга'), findsOneWidget);
    api.offline = false;
    await tester.tap(find.text('Дахин оролдох'));
    await tester.pumpAndSettle();
    expect(find.text('+1550'), findsOneWidget);
    await stop(tester);
  });

  testWidgets('Улсын, Аймгийн: түвшнээр; буцахад дахин ачаалахгүй', (tester) async {
    final api = rankApi();
    api.on('GET /ranking', (r) => ranking(r.url.queryParameters['level'] == 'aimag' ? [row(1, 9, 'Н.Аймаг', 700)] : top));
    await pumpApp(tester, api);
    await openTab(tester);
    await tester.tap(find.text('Аймгийн'));
    await tester.pumpAndSettle();
    expect(find.text('Н.Аймаг'), findsOneWidget);
    expect(find.text('Д.Тэнгисболд'), findsNothing);
    await tester.tap(find.text('Бүгд').last);
    await tester.pumpAndSettle();
    expect(find.text('4300 оноо'), findsOneWidget);
    expect(api.count('GET /ranking'), 2);
    await stop(tester);
  });

  testWidgets('өмнөх жилийн чансааг жилтэй нь; дараагийн хуудас мөн тэр жилээр', (tester) async {
    final api = rankApi();
    api.on('GET /ranking', (r) {
      final page = int.parse(r.url.queryParameters['page']!);
      return ranking(
        [for (var i = 0; i < 50; i++) row(page * 50 + i, page * 100 + i, 'Б.Бөх$page-$i', 9000 - page * 100 - i)],
        currentYear: 2027,
        page: page,
        pages: 2,
      );
    });
    await pumpApp(tester, api);
    await openTab(tester);
    expect(find.text('2026 оны'), findsOneWidget);
    await tester.drag(find.text('Б.Бөх1-4'), const Offset(0, -5000));
    await tester.pumpAndSettle();
    final asked = api.sent.where((r) => r.url.path.endsWith('/ranking')).toList();
    expect(asked, hasLength(2));
    expect(asked[0].url.queryParameters.containsKey('year'), isFalse);
    expect(asked[1].url.queryParameters['year'], '2026');
    await stop(tester);
  });

  testWidgets('ачаалж байна, интернэтгүй, хоосон', (tester) async {
    final api = rankApi();
    final slow = Completer<Json>();
    api.on('GET /ranking', (_) => slow.future);
    await pumpApp(tester, api);
    await openPage(tester, 'Чансаа', settle: false);
    expect(find.text('Ачаалж байна…'), findsOneWidget);
    slow.complete(ranking([]));
    await tester.pumpAndSettle();
    expect(find.text('Чансаанд бөх хараахан алга'), findsOneWidget);
    api.offline = true;
    await tester.tap(find.text('Улсын'));
    await tester.pumpAndSettle();
    expect(find.text('Интернэт алга'), findsOneWidget);
    api
      ..offline = false
      ..on('GET /ranking', (_) => ranking(top));
    await tester.tap(find.text('Дахин оролдох'));
    await tester.pumpAndSettle();
    expect(find.text('4300 оноо'), findsOneWidget);
    await stop(tester);
  });

  testWidgets('онооны дүрэм: серверийн хүснэгтээр, доод дээд хязгаартай, төрөл солино', (tester) async {
    final api = rankApi();
    await pumpApp(tester, api);
    await openTab(tester);
    await tester.tap(find.text('Онооны дүрэм'));
    await tester.pumpAndSettle();
    Finder sum(int n) => find.bySemanticsLabel('$n оноо');
    expect(sum(450), findsOneWidget);
    await tester.tap(find.bySemanticsLabel('Нэгээр нэмэх'));
    await tester.pumpAndSettle();
    expect(sum(650), findsOneWidget);
    for (var i = 0; i < 8; i++) {
      await tester.tap(find.bySemanticsLabel('Нэгээр нэмэх'));
      await tester.pump();
    }
    expect(sum(2550), findsOneWidget);
    await tester.tap(find.text('Улс, аймгийн цолтой бөх'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Сумын цолтой бөх'));
    await tester.pumpAndSettle();
    expect(sum(400), findsOneWidget);
    for (var i = 0; i < 12; i++) {
      await tester.tap(find.bySemanticsLabel('Нэгээр багасгах'), warnIfMissed: false);
      await tester.pump();
    }
    expect(sum(0), findsOneWidget, reason: '4-өөс доош даваанд оноо алга');
    await stop(tester);
  });

  testWidgets('дүрэм ачаалж чадаагүй бол цонхонд нь дахин оролдоно', (tester) async {
    final api = rankApi();
    await pumpApp(tester, api);
    await openTab(tester);
    api.offline = true;
    await tester.tap(find.text('Онооны дүрэм'));
    await tester.pumpAndSettle();
    expect(find.text('Интернэт алга'), findsOneWidget);
    api.offline = false;
    await tester.tap(find.text('Дахин оролдох'));
    await tester.pumpAndSettle();
    expect(find.bySemanticsLabel('450 оноо'), findsOneWidget);
    await stop(tester);
  });

  testWidgets('толгой: буцах сум бусад хуудасныхтай нэг шугамд, жишиг мэдээллийн мөр зүүн захад', (tester) async {
    for (final size in [const Size(390, 844), const Size(360, 640)]) {
      await pumpApp(tester, rankApi(), size: size);
      await openTab(tester);
      expect(tester.getCenter(find.bySemanticsLabel('Буцах')).dx, closeTo(30, 1));
      expect(tester.getTopLeft(find.text('Чансаа').last).dx, closeTo(54, 1));
      final note = find.textContaining('Жишиг мэдээлэл');
      await tester.dragUntilVisible(note, find.byType(ListView).last, const Offset(0, -100));
      expect(tester.getTopLeft(note).dx, 20);
      expect(tester.widget<Text>(note).textAlign, TextAlign.start);
      await stop(tester);
    }
  });

  testWidgets('намхан дэлгэцийн доод мөрийг нээхэд оноо нь цэсний доор далд үлдэхгүй', (tester) async {
    final api = rankApi();
    api.on('GET /wrestlers/2/points', api.routes['GET /wrestlers/1/points']!);
    await pumpApp(tester, api, size: const Size(360, 640));
    await openTab(tester);
    await tester.tap(find.text('С.Бүргэдхүү'));
    await tester.pumpAndSettle();
    expect(tester.getBottomLeft(find.text('12/06')).dy, lessThan(554));
    expect(tester.getBottomLeft(find.text('Бөхийн хуудас')).dy, lessThan(554));
    await stop(tester);
  });

  testWidgets('360 өргөн, 1.3 дахин том үсэг: багтана', (tester) async {
    final api = rankApi(ranking(top, currentYear: 2027));
    await pumpApp(tester, api, size: const Size(360, 640), textScale: 1.3);
    await openTab(tester);
    expect(tester.takeException(), isNull);
    await tester.dragUntilVisible(find.text('Э.Мөнгөнхүү'), find.byType(ListView).last, const Offset(0, -100));
    await tester.tap(find.text('Э.Мөнгөнхүү'));
    await tester.pumpAndSettle();
    await tester.drag(find.byType(ListView).last, const Offset(0, 3000));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Онооны дүрэм'));
    await tester.pumpAndSettle();
    expect(find.text('Бөх хэдэн даваа давсан бэ?'), findsOneWidget);
    expect(tester.takeException(), isNull);
    await stop(tester);
  });
}
