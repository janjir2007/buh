import 'dart:async';
import 'dart:convert';

import 'package:buh_app/screens/fan/wrestlers_screen.dart';
import 'package:buh_app/state.dart';
import 'package:buh_app/widgets/photo_field.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'helpers.dart';
import 'login_test.dart' show accountApi, body, field, person, stop, tap;

Json follow(Json w, [Json? now]) => {...w, 'now': now};

// 1x1 PNG
final png = base64Decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==');

FakeApi meApi({Json extra = const {}, List<Json>? follows}) => accountApi()
  ..on('GET /me', (_) => {...person, ...extra})
  ..on(
    'GET /me/follows',
    (_) =>
        follows ??
        [
          follow(monhon, {'state': 'live', 'round': 4, 'wins': 3}),
          follow(tengis, {'state': 'advanced', 'round': 5, 'wins': 4}),
          follow(burged, {'state': 'out', 'round': 4, 'wins': 3}),
          follow(chuluun),
          follow(khasbaatar, {'state': 'champion', 'round': 7, 'wins': 7}),
        ],
  );

Future<void> openMe(WidgetTester tester) async {
  await tester.tap(find.bySemanticsLabel('Миний хуудас'));
  await tester.pumpAndSettle();
}

Finder toggle(String label) => find.bySemanticsLabel(label);

void main() {
  tearDown(() => pickPhoto = pickFromPhone);

  testWidgets('нэр, дагадаг бөх бүрийн байдал, мэдэгдлийн тохиргоо', (tester) async {
    final handle = tester.ensureSemantics();
    await pumpApp(tester, meApi(), token: 't');
    await openMe(tester);
    expect(find.text('Тэмүүлэн'), findsOneWidget);
    expect(find.text('Т'), findsOneWidget);
    expect(find.bySemanticsLabel('Буцах'), findsNothing, reason: 'таб тул буцах товчгүй');
    expect(find.text('5 бөх дагаж байна'), findsOneWidget);
    expect(find.text('Одоо барилдаж байна'), findsOneWidget);
    expect(find.text('5-р даваанд гарсан'), findsOneWidget);
    expect(find.text('Хасагдсан'), findsOneWidget);
    expect(find.text('Түрүүлсэн', skipOffstage: false), findsOneWidget);
    expect(find.textContaining('7-р даваа', skipOffstage: false), findsNothing);
    await tester.scrollUntilVisible(find.text('Гарах'), 200, scrollable: find.byType(Scrollable).last);
    expect(tester.getSemantics(toggle('Миний бөх барилдах үед')), isSemantics(isToggled: true));
    expect(tester.getSemantics(toggle('Шинэ тэмцээн зарлахад')), isSemantics(isToggled: false));
    handle.dispose();
    await stop(tester);
  });

  testWidgets('тохиргоо шууд солигдоно, сервер аваагүй бол буцна', (tester) async {
    final handle = tester.ensureSemantics();
    final api = meApi()..on('PUT /me/notification-settings', (r) => {'followedMatch': true, 'followedResult': true, 'newTournament': true});
    await pumpApp(tester, api, token: 't');
    await openMe(tester);
    await tap(tester, 'Шинэ тэмцээн зарлахад');
    expect(body(api.sent.last), {'newTournament': true});
    expect(tester.getSemantics(toggle('Шинэ тэмцээн зарлахад')), isSemantics(isToggled: true));
    api.offline = true;
    await tap(tester, 'Шинэ тэмцээн зарлахад');
    expect(tester.getSemantics(toggle('Шинэ тэмцээн зарлахад')), isSemantics(isToggled: true));
    expect(find.text('Интернэт алга. Дахин оролдоно уу.'), findsOneWidget);
    handle.dispose();
    await tester.pumpAndSettle(const Duration(seconds: 5));
    await stop(tester);
  });

  testWidgets('бөх дагаагүй; Бөх нэмэх нь Бөхчүүд рүү', (tester) async {
    final state = await pumpApp(tester, meApi(follows: []), token: 't');
    await openMe(tester);
    expect(find.text('Та бөх дагаагүй байна'), findsOneWidget);
    await tap(tester, 'Бөх нэмэх');
    expect(find.text('Миний бөхчүүд'), findsNothing);
    expect(find.byType(WrestlersScreen), findsOneWidget);
    await tester.tap(find.bySemanticsLabel('Буцах'));
    await tester.pumpAndSettle();
    expect(find.text('Миний бөхчүүд'), findsOneWidget);
    expect(state.tab, AppState.meTab);
    await stop(tester);
  });

  testWidgets('ачаалж байна, интернэтгүй, дахин оролдох; гарах нь ажиллана', (tester) async {
    final api = meApi();
    final slow = Completer<void>();
    api.on('GET /me', (_) async {
      await slow.future;
      return const Reply(500, {'message': 'Серверийн алдаа.'});
    });
    final state = await pumpApp(tester, api, token: 't');
    await tester.tap(find.bySemanticsLabel('Миний хуудас'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.text('Ачаалж байна…'), findsOneWidget);
    slow.complete();
    await tester.pumpAndSettle();
    expect(find.text('Ачаалж чадсангүй'), findsOneWidget);
    api.on('GET /me', (_) => person);
    await tap(tester, 'Дахин оролдох');
    expect(find.text('Тэмүүлэн'), findsOneWidget);
    await tap(tester, 'Гарах');
    expect(state.loggedIn, isFalse);
    expect(find.text('Миний хуудас'), findsNothing);
    expect(find.text('Монгол бөх'), findsOneWidget);
    await stop(tester);
  });

  testWidgets('бүртгэл устгах: нууц үг буруу бол үлдэнэ, зөв бол гарна', (tester) async {
    final api = meApi()
      ..on(
        'DELETE /me',
        (r) => body(r)['password'] == 'password-1' ? {'message': 'ok'} : const Reply(400, {'message': 'Одоогийн нууц үг буруу байна.'}),
      );
    final state = await pumpApp(tester, api, token: 't');
    await openMe(tester);
    await tap(tester, 'Бүртгэл устгах');
    expect(find.text('Бүртгэлээ устгах уу?'), findsOneWidget);
    await tap(tester, 'Бүртгэл устгах');
    expect(api.count('DELETE /me'), 0);
    expect(find.text('Нууц үгээ бичнэ үү.'), findsOneWidget);
    await tester.enterText(field('Нууц үг'), 'wrong-pass');
    await tap(tester, 'Бүртгэл устгах');
    expect(find.text('Одоогийн нууц үг буруу байна.'), findsOneWidget);
    expect(state.loggedIn, isTrue);
    await tester.enterText(field('Нууц үг'), 'password-1');
    await tap(tester, 'Бүртгэл устгах');
    expect(state.loggedIn, isFalse);
    expect(find.text('Монгол бөх'), findsOneWidget);
    expect(find.text('Таны бүртгэл устлаа.'), findsOneWidget);
    await tester.pumpAndSettle(const Duration(seconds: 5));
    await stop(tester);
  });

  testWidgets('нууц үггүй (Google) бүртгэлээс нууц үг асуухгүй; Болих нь юу ч устгахгүй', (tester) async {
    final api = meApi(extra: {'hasPassword': false})..on('DELETE /me', (_) => {'message': 'ok'});
    final state = await pumpApp(tester, api, token: 't');
    await openMe(tester);
    await tap(tester, 'Бүртгэл устгах');
    expect(find.byType(EditableText), findsNothing);
    await tap(tester, 'Болих');
    expect(api.count('DELETE /me'), 0);
    await tap(tester, 'Бүртгэл устгах');
    await tap(tester, 'Бүртгэл устгах');
    expect(state.loggedIn, isFalse);
    await tester.pumpAndSettle(const Duration(seconds: 5));
    await stop(tester);
  });

  group('Би бөх', () {
    testWidgets('дутуу бол хэлнэ; зурагтай илгээнэ; дараа нь шалгаж байна гэж харагдана', (tester) async {
      final api = meApi();
      api.on('POST /me/role-request', (_) {
        api.on(
          'GET /me',
          (_) => {
            ...person,
            'roleRequest': {'status': 'pending', 'reason': null},
          },
        );
        return const Reply(201, {'status': 'pending'});
      });
      pickPhoto = (_) async => (name: 'card.png', bytes: png);
      await pumpApp(tester, api, token: 't');
      await openMe(tester);
      await tap(tester, 'Би бөх');
      await tap(tester, 'Хүсэлт илгээх');
      expect(find.text('Овог, нэрээ бичнэ үү.'), findsOneWidget);
      await tester.enterText(field('Овог, нэр'), 'Г.Даваадорж');
      await tap(tester, 'Хүсэлт илгээх');
      expect(find.text('Аймгаа сонгоно уу.'), findsOneWidget);
      await tap(tester, 'Аймгаа сонгоно уу');
      await tap(tester, 'Архангай');
      await tap(tester, 'Хүсэлт илгээх');
      expect(find.text('Зураг хавсаргана уу.'), findsOneWidget);
      await tap(tester, 'Залуу бөх');
      await tap(tester, 'Сумын цолтой');
      await tap(tester, 'Бөхийн үнэмлэхийн зураг');
      await tap(tester, 'Зургийн сангаас сонгох');
      expect(find.text('Зураг хавсаргасан'), findsOneWidget);
      expect(api.count('POST /me/role-request'), 0);
      await tap(tester, 'Хүсэлт илгээх');
      final sent = api.sent.firstWhere((r) => r.method == 'POST');
      expect(sent.headers['content-type'], startsWith('multipart/form-data'));
      expect(sent.headers['authorization'], 'Bearer t');
      final text = utf8.decode(sent.bodyBytes, allowMalformed: true);
      for (final part in ['Г.Даваадорж', 'Архангай', 'name="titleLevel"', 'sum', 'name="image"; filename="card.png"']) {
        expect(text, contains(part));
      }
      expect(find.text('Илгээлээ'), findsOneWidget);
      expect(find.text('Зөвшөөрсний дараа мэдэгдэл ирнэ. Тэр хүртэл үзэгчийн хэсгийг ашиглаарай.'), findsOneWidget);
      await tap(tester, 'Ойлголоо');
      expect(find.text('Хүсэлтийг холбоо шалгаж байна'), findsOneWidget);
      await stop(tester);
    });

    testWidgets('цолгүй бол titleLevel илгээхгүй; алдаа гарвал бичсэн нь үлдэнэ', (tester) async {
      final api = meApi()..on('POST /me/role-request', (_) => const Reply(409, {'message': 'Таны хүсэлтийг холбоо шалгаж байна.'}));
      pickPhoto = (_) async => (name: 'card.png', bytes: png);
      await pumpApp(tester, api, token: 't');
      await openMe(tester);
      await tap(tester, 'Би бөх');
      await tester.enterText(field('Овог, нэр'), 'Г.Даваадорж');
      await tap(tester, 'Аймгаа сонгоно уу');
      await tap(tester, 'Төв');
      await tap(tester, 'Бөхийн үнэмлэхийн зураг');
      await tap(tester, 'Зургийн сангаас сонгох');
      await tap(tester, 'Хүсэлт илгээх');
      expect(find.text('Таны хүсэлтийг холбоо шалгаж байна.'), findsOneWidget);
      expect(find.text('Г.Даваадорж'), findsOneWidget);
      expect(utf8.decode(api.sent.last.bodyBytes, allowMalformed: true), isNot(contains('titleLevel')));
      await stop(tester);
    });

    testWidgets('камерын зөвшөөрөлгүй, хэт том зураг', (tester) async {
      await pumpApp(tester, meApi(), token: 't');
      await openMe(tester);
      await tap(tester, 'Би бөх');
      pickPhoto = (_) async => throw PlatformException(code: 'camera_access_denied');
      await tap(tester, 'Бөхийн үнэмлэхийн зураг');
      await tap(tester, 'Зураг авах');
      expect(find.textContaining('зөвшөөр'), findsOneWidget);
      pickPhoto = (_) async => (name: 'big.jpg', bytes: Uint8List(5 * 1024 * 1024 + 1));
      await tap(tester, 'Бөхийн үнэмлэхийн зураг');
      await tap(tester, 'Зураг авах');
      expect(find.text('Зураг 5 MB-аас бага байх ёстой.'), findsOneWidget);
      expect(find.text('Зураг хавсаргасан'), findsNothing);
      await stop(tester);
    });

    testWidgets('татгалзсан бол шалтгаантай, дахин илгээж болно; баталгаажсан бол хүсэлтгүй', (tester) async {
      await pumpApp(
        tester,
        meApi(
          extra: {
            'roleRequest': {'status': 'rejected', 'reason': 'Зураг тод биш'},
          },
        ),
        token: 't',
      );
      await openMe(tester);
      expect(find.text('Татгалзсан: Зураг тод биш'), findsOneWidget);
      await tap(tester, 'Би бөх');
      expect(find.text('Хүсэлт илгээх'), findsOneWidget);
      await stop(tester);
      await pumpApp(
        tester,
        meApi(
          extra: {
            'wrestler': tengis,
            'roleRequest': {'status': 'approved', 'reason': null},
          },
        ),
        token: 't',
      );
      await openMe(tester);
      expect(find.text('Би бөх'), findsNothing);
      expect(find.text('Бөхийн эрх баталгаажсан'), findsOneWidget);
      await stop(tester);
    });
  });

  testWidgets('360 x1.3: миний хуудас, устгах, Би бөх багтана', (tester) async {
    await pumpApp(tester, meApi(), token: 't', size: const Size(360, 640), textScale: 1.3);
    await openMe(tester);
    await tap(tester, 'Бүртгэл устгах');
    await tap(tester, 'Болих');
    await tap(tester, 'Би бөх');
    await tap(tester, 'Хүсэлт илгээх');
    await tap(tester, 'Аймгаа сонгоно уу');
    await tester.tap(find.bySemanticsLabel('Хаах'));
    await tester.pumpAndSettle();
    expect(find.text('Архангай'), findsNothing);
    expect(tester.takeException(), isNull);
    await stop(tester);
  });
}
