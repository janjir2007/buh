import 'dart:async';
import 'dart:convert';

import 'package:buh_app/widgets/photo_field.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'helpers.dart';
import 'login_test.dart' show field, stop, tap;
import 'me_test.dart' show png;
import 'record_test.dart' show Record, openRecord, record, request, title;

const post = 'POST /bukh/title-requests', send = 'Холбоонд илгээх', photo = 'Үнэмлэх эсвэл гэрчилгээ', name = 'Аль наадам';

class Titles extends Record {
  String? state;
  Titles() {
    api.on(
      'GET /bukh/titles',
      (_) => [
        {...title(1, 'Аймгийн арслан'), 'state': 'owned'},
        {...title(8, 'Улсын харцага'), 'state': 'pending'},
        {...title(9, 'Улсын начин'), 'state': state},
        {...title(10, 'Улсын заан'), 'state': null},
      ],
    );
    api.on(post, (_) => _save(const Reply(201, {'status': 'pending'})));
  }
  Reply _save(Reply r) {
    state = 'pending';
    data2 = record(requests: [request('pending')]);
    return r;
  }
}

Future<void> openForm(WidgetTester tester, Titles b, {Size size = const Size(390, 844), double textScale = 1}) async {
  await openRecord(tester, b, size: size, textScale: textScale);
  await tester.scrollUntilVisible(find.text('Шинэ цол мэдүүлэх'), 200, scrollable: find.byType(Scrollable).hitTestable().first);
  await tap(tester, 'Шинэ цол мэдүүлэх');
}

Future<void> fill(WidgetTester tester) async {
  await tap(tester, 'Цолоо сонгоно уу');
  await tap(tester, 'Улсын начин');
  await tester.enterText(field(name), 'Улсын наадам');
  await tap(tester, photo);
  await tap(tester, 'Зургийн сангаас сонгох');
}

void main() {
  setUp(() => pickPhoto = (_) async => (name: 'cert.png', bytes: png));
  tearDown(() => pickPhoto = pickFromPhone);

  testWidgets('дутуу бол илгээхгүй; авсан, хянагдаж буй цол сонголтод алга; илгээсний дараа амжилтад харагдана', (tester) async {
    final b = Titles();
    await openForm(tester, b);
    await tap(tester, send);
    for (final t in ['Цолоо сонгоно уу.', 'Аль наадам болохыг бичнэ үү.', 'Зураг хавсаргана уу.']) {
      expect(find.text(t), findsOneWidget, reason: t);
    }
    expect(b.api.count(post), 0);
    await tap(tester, 'Цолоо сонгоно уу');
    expect(find.text('Улсын харцага'), findsNothing);
    expect(find.text('Аймгийн арслан'), findsNothing);
    await tap(tester, 'Улсын заан');
    await tap(tester, 'Улсын заан');
    await tap(tester, 'Улсын начин');
    await tap(tester, '2026');
    await tap(tester, '2024');
    await tester.enterText(field(name), ' Улсын наадам ');
    await tap(tester, photo);
    await tap(tester, 'Зургийн сангаас сонгох');
    expect(find.text('Зураг хавсаргасан'), findsOneWidget);
    await tap(tester, send);
    final sent = b.api.sent.firstWhere((r) => r.method == 'POST');
    final parts = utf8.decode(sent.bodyBytes, allowMalformed: true).replaceAll('\r\n', '\n');
    for (final (key, value) in [('titleId', '9'), ('year', '2024'), ('naadam', 'Улсын наадам')]) {
      expect(parts, matches(RegExp('name="$key"[^]*?\n\n$value\n')), reason: key);
    }
    expect(parts, contains('name="image"; filename="cert.png"'));
    expect(find.text('Илгээлээ'), findsOneWidget);
    await tap(tester, 'Ойлголоо');
    expect(find.text('Миний амжилт'), findsOneWidget);
    expect(find.text('Хянагдаж байна'), findsOneWidget);
    await stop(tester);
  });

  testWidgets('илгээж чадаагүй: илгээлээ гэхгүй, бичсэн нь, зураг нь үлдэнэ; дахин дарахад явна', (tester) async {
    final b = Titles();
    await openForm(tester, b);
    await fill(tester);
    void kept() {
      for (final t in ['Улсын начин', 'Улсын наадам', 'Зураг хавсаргасан', send]) {
        expect(find.text(t), findsOneWidget, reason: t);
      }
      expect(find.text('Илгээлээ'), findsNothing);
    }

    b.api.offline = true;
    await tap(tester, send);
    kept();
    expect(find.textContaining('нтернэт'), findsOneWidget);
    b.api.offline = false;
    final ok = b.api.routes[post]!;
    b.api.on(post, (_) => const Reply(400, {'message': 'Зургийн файл буруу байна.'}));
    await tap(tester, send);
    kept();
    expect(find.text('Зургийн файл буруу байна.'), findsOneWidget);
    b.api.on(post, ok);
    await tap(tester, send);
    expect(find.text('Илгээлээ'), findsOneWidget);
    await stop(tester);
  });

  testWidgets('удаан: илгээж байна, давхар илгээхгүй; хариу нь алдагдсан ч хадгалагдсан бол илгээлээ', (tester) async {
    final b = Titles();
    final reply = Completer<void>();
    b.api.on(post, (_) async {
      await reply.future;
      return b._save(const Reply(502, null));
    });
    await openForm(tester, b);
    await fill(tester);
    await tester.ensureVisible(find.text(send));
    await tester.tap(find.text(send));
    await tester.pump(const Duration(seconds: 20));
    expect(find.text('Илгээж байна…'), findsOneWidget);
    await tester.tap(find.text('Илгээж байна…'));
    reply.complete();
    await tester.pumpAndSettle();
    expect(b.api.count(post), 1);
    expect(find.text('Илгээлээ'), findsOneWidget);
    await stop(tester);
  });

  testWidgets('камерын зөвшөөрөлгүй, 5 MB-аас том зураг: учрыг хэлнэ, өмнөх зураг үлдэнэ', (tester) async {
    await openForm(tester, Titles());
    pickPhoto = (_) async => throw PlatformException(code: 'camera_access_denied');
    await tap(tester, photo);
    await tap(tester, 'Зураг авах');
    expect(find.textContaining('тохиргооноос зөвшөөрнө үү'), findsOneWidget);
    pickPhoto = (_) async => (name: 'cert.png', bytes: png);
    await tap(tester, photo);
    await tap(tester, 'Зураг авах');
    expect(find.textContaining('тохиргооноос'), findsNothing);
    pickPhoto = (_) async => (name: 'big.jpg', bytes: Uint8List(5 * 1024 * 1024 + 1));
    await tap(tester, photo);
    await tap(tester, 'Зураг авах');
    expect(find.text('Зураг 5 MB-аас бага байх ёстой.'), findsOneWidget);
    expect(find.text('Зураг хавсаргасан'), findsOneWidget);
    await stop(tester);
  });

  testWidgets('цолны жагсаалт: ачаалж байна, интернэтгүй, дахин оролдох; мэдүүлэх цолгүй', (tester) async {
    final b = Titles();
    final list = b.api.routes['GET /bukh/titles']!;
    await openRecord(tester, b);
    b.api.on('GET /bukh/titles', (_) => Completer<Object?>().future);
    await tester.tap(find.text('Шинэ цол мэдүүлэх'));
    await tester.pump(const Duration(milliseconds: 600));
    await tester.pump(const Duration(milliseconds: 600));
    expect(find.text('Ачаалж байна…'), findsOneWidget);
    await tester.pump(const Duration(seconds: 15));
    await tester.pump();
    expect(find.text('Интернэт алга'), findsOneWidget);
    b.api.on('GET /bukh/titles', list);
    await tap(tester, 'Дахин оролдох');
    expect(find.text('Цолоо сонгоно уу'), findsOneWidget);
    await stop(tester);
    final none = Titles()
      ..api.on(
        'GET /bukh/titles',
        (_) => [
          {...title(1, 'Аймгийн арслан'), 'state': 'owned'},
        ],
      );
    await openForm(tester, none);
    expect(find.text('Мэдүүлэх цол алга'), findsOneWidget);
    expect(find.text(send), findsNothing);
    await stop(tester);
  });

  testWidgets('360 x1.3: маягт, алдаа, илгээлээ багтана', (tester) async {
    await openForm(tester, Titles(), size: const Size(360, 640), textScale: 1.3);
    await tap(tester, send);
    expect(tester.takeException(), isNull);
    await tap(tester, 'Цолоо сонгоно уу');
    await tap(tester, 'Улсын начин');
    await tester.ensureVisible(field(name));
    await tester.enterText(field(name), 'Улсын наадам');
    await tap(tester, photo);
    await tap(tester, 'Зургийн сангаас сонгох');
    await tap(tester, send);
    expect(find.text('Илгээлээ'), findsOneWidget);
    expect(tester.takeException(), isNull);
    await stop(tester);
  });
}
