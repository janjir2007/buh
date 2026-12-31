import 'dart:async';

import 'package:buh_app/screens/fan/ranking_screen.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'bukh_test.dart' show Bukh, later, normal, open;
import 'helpers.dart';
import 'login_test.dart' show stop, tap;
import 'profile_test.dart' show Profile;

Json point(String date, int points) => {'date': date, 'points': points, 'tournament': 'Цом'};
Json title(int id, String name) => {'id': id, 'name': name, 'level': 'aimag'};
Json request(String status, {String reason = '', String name = 'Улсын начин'}) => {
  'id': 9,
  'title': title(9, name),
  'year': 2026,
  'naadam': 'Улсын наадам',
  'status': status,
  'reason': reason,
};

Json record({int currentYear = 2026, Object? rank = 6, List<Json>? points, List<Json>? titles, List<Json> requests = const []}) => {
  'currentYear': currentYear,
  'rank': {'year': 2026, 'rank': rank, 'total': rank == null ? 0 : 1700},
  'season': {'year': 2026, 'bouts': 54, 'wins': 38, 'losses': 16},
  'points': points ?? [point('2026-11-14', 250), point('2026-11-28', 450), point('2026-12-06', 350), point('2026-12-13', 650)],
  'titles':
      titles ??
      [
        {'id': 1, 'year': 2022, 'title': title(1, 'Аймгийн арслан')},
        {'id': 2, 'year': 2020, 'title': title(2, 'Аймгийн заан')},
      ],
  'requests': requests,
};

class Record extends Profile {
  Json data2;
  Record([Json? r]) : data2 = r ?? record() {
    api.on('GET /bukh/record', (_) => data2);
  }
}

Future<void> openRecord(WidgetTester tester, Bukh b, {Size size = const Size(390, 844), double textScale = 1}) async {
  await open(tester, b, size: size, textScale: textScale);
  await tester.tap(find.text('Би').last);
  await tester.pumpAndSettle();
  await tap(tester, 'Миний амжилт, цол');
}

void main() {
  testWidgets('чансаа, жил, оноо, цол; чансаа руу орж буцна; цэснээс нүүр рүү', (tester) async {
    final b = Record();
    b.api.on(
      'GET /ranking',
      (_) => {
        'year': 2026,
        'currentYear': 2026,
        'items': [
          {'rank': 6, 'wrestler': khasbaatar, 'total': 1700},
        ],
        'pages': 1,
      },
    );
    await openRecord(tester, b);
    for (final t in ['Миний амжилт', 'Чансаа', '6-р', '1700 оноо', 'Энэ жил', '38', 'ялалт, 16 ялагдал', '+650', '12/13', '2022', 'Аймгийн арслан']) {
      expect(find.text(t), findsOneWidget, reason: t);
    }
    await tester.tap(find.text('6-р'));
    await tester.pumpAndSettle();
    expect(find.byType(RankingScreen), findsOneWidget);
    await tester.tap(find.bySemanticsLabel('Буцах').last);
    await tester.pumpAndSettle();
    expect(find.text('Миний амжилт'), findsOneWidget);
    await tester.tap(find.text('Нүүр').last);
    await tester.pumpAndSettle();
    expect(find.text('Миний амжилт'), findsNothing);
    await tester.scrollUntilVisible(find.text('Бүх амжилтаа харах'), 200, scrollable: find.byType(Scrollable).hitTestable().first);
    await tap(tester, 'Бүх амжилтаа харах');
    expect(find.text('Миний амжилт'), findsOneWidget);
    await stop(tester);
  });

  testWidgets('шинэ жил: хуучин оныг он дээр нь хэлнэ; оноо, цолгүй ч зурагдана', (tester) async {
    await openRecord(tester, Record(record(currentYear: 2027)));
    for (final t in ['2026 оны чансаа', '2026 он', '2026 онд авсан оноо']) {
      expect(find.text(t), findsOneWidget, reason: t);
    }
    expect(find.text('Энэ жил'), findsNothing);
    await stop(tester);
    await openRecord(tester, Record(record(rank: null, points: [], titles: [])));
    expect(find.text('Оноо алга'), findsOneWidget);
    expect(find.text('Одоогоор бүртгэлтэй цол алга.'), findsOneWidget);
    expect(find.text('Авсан оноо'), findsNothing);
    await stop(tester);
  });

  testWidgets('цолны хүсэлт: хянагдаж буй, татгалзсан шалтгаантай; зөвшөөрөхөд цолонд орно', (tester) async {
    final b = Record(record(requests: [request('pending')]));
    await openRecord(tester, b);
    expect(find.text('Улсын начин'), findsOneWidget);
    expect(find.text('Хянагдаж байна'), findsOneWidget);
    b.data2 = record(requests: [request('rejected', reason: 'Зураг бүдэг')]);
    await later(tester, 31);
    expect(find.text('Татгалзсан: Зураг бүдэг'), findsOneWidget);
    expect(find.text('Хянагдаж байна'), findsNothing);
    b.data2 = record(
      titles: [
        {'id': 3, 'year': 2026, 'title': title(9, 'Улсын начин')},
      ],
    );
    await later(tester, 31);
    expect(find.text('Улсын начин'), findsOneWidget);
    expect(find.textContaining('Татгалзсан'), findsNothing);
    await stop(tester);
  });

  testWidgets('ачаалж байна; интернэтгүй, дахин оролдох; хуучин мэдээлэл хэвээр', (tester) async {
    final slow = Record()..api.on('GET /bukh/record', (_) => Completer<Object?>().future);
    await open(tester, slow);
    await tester.tap(find.text('Би').last);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Миний амжилт, цол'));
    await tester.pump(const Duration(milliseconds: 600));
    await tester.pump(const Duration(milliseconds: 600));
    expect(find.text('Ачаалж байна…'), findsOneWidget);
    await tester.pump(const Duration(seconds: 15));
    await tester.pump();
    expect(find.text('Интернэт алга'), findsOneWidget);
    slow.api.on('GET /bukh/record', (_) => slow.data2);
    await tap(tester, 'Дахин оролдох');
    expect(find.text('6-р'), findsOneWidget);
    slow.api.offline = true;
    await later(tester, 31);
    expect(find.text('6-р'), findsOneWidget);
    await stop(tester);
  });

  testWidgets('360 x1.3, 14 тэмцээний оноо: багтана, хамгийн сүүлийнх нь харагдана', (tester) async {
    final many = [for (var i = 1; i <= 14; i++) point('2026-${'$i'.padLeft(2, '0').replaceAll(RegExp('1[34]'), '12')}-${10 + i}', i * 100)];
    for (final r in [
      record(
        points: many,
        requests: [request('pending', name: 'Монгол Улсын аварга')],
      ),
      record(
        points: many.take(1).toList(),
        currentYear: 2027,
        requests: [request('rejected', reason: 'Гэрчилгээний зураг бүдэг, дахин авна уу')],
      ),
    ]) {
      await openRecord(tester, Record(r), size: const Size(360, 640), textScale: 1.3);
      expect(tester.takeException(), isNull);
      if (r['currentYear'] == 2026) expect(find.text('+1400').hitTestable(), findsOneWidget);
      await tester.drag(find.byType(Scrollable).hitTestable().first, const Offset(0, -2000));
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      await stop(tester);
    }
  });

  testWidgets('чансааны хуудас үзэгчийн хэсэгт ч буцах товчтой', (tester) async {
    final b = Bukh(normal())..me = null;
    b.api.on('GET /ranking', (_) => {'year': 2026, 'currentYear': 2026, 'items': <Json>[], 'pages': 1});
    await open(tester, b, known: false);
    await openPage(tester, 'Чансаа');
    expect(find.byType(RankingScreen), findsOneWidget);
    await tester.tap(find.bySemanticsLabel('Буцах'));
    await tester.pumpAndSettle();
    expect(find.byType(RankingScreen), findsNothing);
    await stop(tester);
  });

  testWidgets('цолны хариу хэдхэн секундэд харагдана', (tester) async {
    for (final (status, text) in [('rejected', 'Татгалзсан: Зураг бүдэг'), ('approved', 'Улсын начин')]) {
      final b = Record(record(requests: [request('pending')]));
      await openRecord(tester, b);
      expect(find.text('Хянагдаж байна'), findsOneWidget);
      b.data2 = status == 'rejected'
          ? record(requests: [request(status, reason: 'Зураг бүдэг')])
          : record(
              titles: [
                {'id': 3, 'year': 2026, 'title': title(9, 'Улсын начин')},
              ],
            );
      await later(tester, 6);
      expect(find.text(text), findsOneWidget);
      expect(find.text('Хянагдаж байна'), findsNothing);
      await stop(tester);
    }
  });
}
