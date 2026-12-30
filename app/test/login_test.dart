import 'dart:convert';

import 'package:buh_app/widgets/input_field.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'helpers.dart';

Future<void> stop(WidgetTester tester) => tester.pumpWidget(const SizedBox());

Finder field(String label) =>
    find.descendant(of: find.byWidgetPredicate((w) => w is InputField && w.label == label), matching: find.byType(EditableText));
Json body(http.Request r) => jsonDecode(r.body) as Json;

final person = {'id': 7, 'name': 'Тэмүүлэн', 'phone': '88110001', 'hasPassword': true, 'following': 0, 'wrestler': null, 'roleRequest': null};

FakeApi accountApi() => FakeApi(home())
  ..on('POST /auth/register/code', (_) => {'message': 'Код илгээлээ.'})
  ..on('POST /auth/reset/code', (_) => {'message': 'Код илгээлээ.'})
  ..on('GET /me', (_) => person)
  ..on('GET /me/notification-settings', (_) => {'followedMatch': true, 'followedResult': true, 'newTournament': false});

Future<void> tap(WidgetTester tester, String text) async {
  await tester.ensureVisible(find.text(text).last);
  await tester.pumpAndSettle();
  await tester.tap(find.text(text).last);
  await tester.pumpAndSettle();
}

Future<void> openLogin(WidgetTester tester) async {
  await tester.tap(meTab);
  await tester.pumpAndSettle();
}

Future<void> fillRegister(WidgetTester tester) async {
  await tap(tester, 'Бүртгүүлэх');
  await tester.enterText(field('Нэр'), ' Тэмүүлэн ');
  await tester.enterText(field('Утасны дугаар'), '88110001');
  await tester.enterText(field('Нууц үг'), 'password-1');
  await tap(tester, 'Бүртгүүлэх');
}

void main() {
  testWidgets('бүртгүүлэх: талбарууд, код, дараа нь нэвтэрсэн, миний хуудас', (tester) async {
    final api = accountApi()..on('POST /auth/register', (_) => {'token': 'new-token', 'user': person});
    final state = await pumpApp(tester, api);
    await openLogin(tester);
    await tap(tester, 'Бүртгүүлэх');
    await tap(tester, 'Бүртгүүлэх');
    expect(find.text('Нэрээ бичнэ үү.'), findsOneWidget);
    expect(find.text('8 оронтой дугаараа бичнэ үү.'), findsOneWidget);
    expect(find.text('Хамгийн багадаа 8 тэмдэгт бичнэ үү.'), findsOneWidget);
    expect(api.count('POST /auth/register/code'), 0);
    await tap(tester, 'Нэвтрэх');
    await fillRegister(tester);
    expect(body(api.sent.last), {'phone': '88110001'});
    expect(find.text('Код оруулах'), findsOneWidget);
    expect(find.textContaining('88110001'), findsOneWidget);
    await tap(tester, 'Баталгаажуулах');
    expect(find.text('Кодоо бичнэ үү.'), findsOneWidget);
    expect(api.count('POST /auth/register'), 0);
    await tester.enterText(field('Код'), '1234');
    await tap(tester, 'Баталгаажуулах');
    final sent = api.sent.firstWhere((r) => r.url.path.endsWith('/auth/register'));
    expect(body(sent), {'name': 'Тэмүүлэн', 'phone': '88110001', 'password': 'password-1', 'code': '1234'});
    expect(state.loggedIn, isTrue);
    expect(find.text('Миний хуудас'), findsOneWidget);
    await stop(tester);
  });

  testWidgets('бүртгэлтэй дугаар: алдаа маягт дээрээ, код руу шилжихгүй', (tester) async {
    final api = accountApi()
      ..on('POST /auth/register/code', (_) => const Reply(409, {'message': 'Энэ утасны дугаар бүртгэлтэй байна. Нэвтэрнэ үү.'}));
    await pumpApp(tester, api);
    await openLogin(tester);
    await fillRegister(tester);
    expect(find.text('Энэ утасны дугаар бүртгэлтэй байна. Нэвтэрнэ үү.'), findsOneWidget);
    expect(find.text('Код оруулах'), findsNothing);
    await stop(tester);
  });

  testWidgets('буруу код дэлгэц дээрээ үлдэнэ; дахин илгээх нь минутын дараа; буцахад бичсэн нь хэвээр', (tester) async {
    final api = accountApi()..on('POST /auth/register', (_) => const Reply(400, {'message': 'Код буруу эсвэл хугацаа нь дууссан байна.'}));
    final state = await pumpApp(tester, api);
    await openLogin(tester);
    await fillRegister(tester);
    await tester.enterText(field('Код'), '9999');
    await tap(tester, 'Баталгаажуулах');
    expect(find.text('Код буруу эсвэл хугацаа нь дууссан байна.'), findsOneWidget);
    expect(state.loggedIn, isFalse);
    expect(find.text('Код дахин илгээх'), findsNothing);
    await tester.pump(const Duration(seconds: 61));
    await tester.pumpAndSettle();
    await tap(tester, 'Код дахин илгээх');
    expect(api.count('POST /auth/register/code'), 2);
    expect(find.text('Код дахин илгээх'), findsNothing);
    await tester.tap(find.bySemanticsLabel('Буцах'));
    await tester.pumpAndSettle();
    expect(tester.widget<EditableText>(field('Утасны дугаар')).controller.text, '88110001');
    await stop(tester);
  });

  testWidgets('нууц үг сэргээх: дугаар, код, шинэ нууц үг', (tester) async {
    final api = accountApi()..on('POST /auth/reset', (_) => {'token': 'new-token', 'user': person});
    final state = await pumpApp(tester, api);
    await openLogin(tester);
    await tester.enterText(field('Утасны дугаар'), '88110001');
    await tap(tester, 'Нууц үг мартсан?');
    expect(find.text('Нууц үг сэргээх'), findsOneWidget);
    expect(find.text('Мессежээр код илгээнэ.'), findsOneWidget);
    await tap(tester, 'Код авах');
    await tester.enterText(field('Код'), '1234');
    await tester.enterText(field('Шинэ нууц үг'), 'short');
    await tap(tester, 'Нууц үг солих');
    expect(find.text('Хамгийн багадаа 8 тэмдэгт бичнэ үү.'), findsOneWidget);
    await tester.enterText(field('Шинэ нууц үг'), 'password-2');
    await tap(tester, 'Нууц үг солих');
    final sent = api.sent.firstWhere((r) => r.url.path.endsWith('/auth/reset'));
    expect(body(sent), {'phone': '88110001', 'password': 'password-2', 'code': '1234'});
    expect(state.loggedIn, isTrue);
    await stop(tester);
  });

  testWidgets('интернэтгүй: юу болсныг хэлээд бичсэн нь үлдэнэ', (tester) async {
    final api = accountApi();
    await pumpApp(tester, api);
    await openLogin(tester);
    api.offline = true;
    await fillRegister(tester);
    expect(find.textContaining('Сервертэй холбогдож чадсангүй'), findsOneWidget);
    expect(tester.widget<EditableText>(field('Нууц үг')).controller.text, 'password-1');
    await stop(tester);
  });

  testWidgets('зураг: намхан дэлгэцэд гарчиг үүлэн дээр гарахгүй, өндөрт дизайнаараа доод захаар', (tester) async {
    for (final (size, y) in [(const Size(360, 640), -0.5), (const Size(390, 844), 1.0)]) {
      await pumpApp(tester, accountApi(), size: size);
      await openLogin(tester);
      final photo = find.byWidgetPredicate((w) => w is Image && w.image is AssetImage && (w.image as AssetImage).assetName.endsWith('steppe.jpg'));
      expect(tester.widget<Image>(photo.last).alignment, Alignment(0, y));
      await stop(tester);
    }
  });

  testWidgets('360 x1.3: бүртгүүлэх, код, сэргээх багтана', (tester) async {
    final api = accountApi();
    await pumpApp(tester, api, size: const Size(360, 640), textScale: 1.3);
    await openLogin(tester);
    await fillRegister(tester);
    expect(find.text('Код оруулах'), findsOneWidget);
    await tap(tester, 'Баталгаажуулах');
    await tester.tap(find.bySemanticsLabel('Буцах'));
    await tester.pumpAndSettle();
    await tap(tester, 'Нэвтрэх');
    await tap(tester, 'Нууц үг мартсан?');
    await tap(tester, 'Код авах');
    expect(find.text('Шинэ нууц үг'), findsOneWidget);
    expect(tester.takeException(), isNull);
    await stop(tester);
  });
}
