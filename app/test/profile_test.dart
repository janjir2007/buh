import 'dart:async';

import 'package:buh_app/api.dart';
import 'package:buh_app/screens/shell.dart';
import 'package:buh_app/state.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;

import 'bukh_test.dart' show Bukh, later, normal, open;
import 'helpers.dart';
import 'login_test.dart' show body, field, stop, tap;

Json change(int id, String field, String from, String to, {String status = 'pending', String reason = ''}) => {
  'id': id,
  'field': field,
  'oldValue': from,
  'newValue': to,
  'status': status,
  'reason': reason,
};

/// Мэдээлэл, өөрчлөлтийн хүсэлтээ санадаг хуурамч сервер
class Profile extends Bukh {
  List<Json> pending = [], rejected = [];
  Json data = {...khasbaatar, 'sum': 'Галуут', 'club': 'Их Тал', 'height': 184, 'weight': 118, 'phone': '88110000', 'hasPassword': true};
  Profile() : super(normal()) {
    api.on('GET /bukh/profile', (_) => {...data, 'pending': pending, 'rejected': rejected});
    api.on('POST /bukh/profile-changes', (r) {
      pending = [for (final (i, c) in (body(r)['changes']! as List).indexed) change(50 + i, (c as Map)['field'] as String, '', '${c['value']}')];
      return Reply(201, pending);
    });
    api.on('DELETE /bukh/profile-changes/50', (_) {
      pending = [];
      return {'message': 'ok'};
    });
  }
}

const changed = 'Таны дугаар солигдлоо. Одооноос 9911 2233 дугаараар нэвтэрнэ үү.', phoneCode = 'POST /bukh/phone-code';
const post = 'POST /bukh/profile-changes', waiting = 'Хянагдаж байна';

Future<void> openMe(WidgetTester tester, Bukh b, {Size size = const Size(390, 844), double textScale = 1}) async {
  await open(tester, b, size: size, textScale: textScale);
  await tester.tap(find.text('Би').last);
  await tester.pumpAndSettle();
}

Future<void> edit(WidgetTester tester, String label) async {
  await tester.ensureVisible(find.bySemanticsLabel('$label засах'));
  await tester.pumpAndSettle();
  await tester.tap(find.bySemanticsLabel('$label засах'));
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('мэдээлэл; жин засах: сервер баталсны дараа л хянагдаж байна, одоогийн утга хэвээр; болих', (tester) async {
    final b = Profile();
    await openMe(tester, b);
    for (final t in ['Ж.Хасбаатар', 'Баталгаажсан бөх', '118 кг', '184 см', 'Баянхонгор, Галуут', 'Их Тал', '8811 0000']) {
      expect(find.text(t), findsOneWidget, reason: t);
    }
    expect(find.text(waiting), findsNothing);
    final reply = Completer<void>(), handle = b.api.routes[post]!;
    b.api.on(post, (r) async {
      await reply.future;
      return handle(r);
    });
    await edit(tester, 'Жин');
    expect(tester.widget<EditableText>(field('Жин, кг')).controller.text, '118');
    await tester.enterText(field('Жин, кг'), '121');
    await tester.tap(find.text('Илгээх'));
    await tester.pump(const Duration(seconds: 1));
    expect(find.text('Илгээж байна…'), findsOneWidget);
    expect(find.text(waiting), findsNothing);
    reply.complete();
    await tester.pumpAndSettle();
    expect(body(b.api.sent.lastWhere((r) => r.method == 'POST')), {
      'changes': [
        {'field': 'weight', 'value': '121'},
      ],
    });
    expect(find.text('Илгээх'), findsNothing);
    expect(find.text('118 кг, шинэ 121 кг'), findsOneWidget);
    expect(find.text(waiting), findsOneWidget);
    expect(find.bySemanticsLabel('Жин засах'), findsNothing);
    await tap(tester, 'Болих');
    expect(find.text('118 кг'), findsOneWidget);
    await stop(tester);
  });

  testWidgets('хоосон, өөрчлөөгүй бол илгээхгүй; серверийн алдаа маягт дээр, бичсэн нь үлдэнэ', (tester) async {
    final b = Profile()..api.on(post, (_) => const Reply(400, {'message': 'Жин 40-300 хооронд байх ёстой.'}));
    await openMe(tester, b);
    await edit(tester, 'Жин');
    await tap(tester, 'Илгээх');
    expect(find.text('Шинэ утга одоогийнхтой ижил байна.'), findsOneWidget);
    await tester.enterText(field('Жин, кг'), ' ');
    await tap(tester, 'Илгээх');
    expect(find.text('Шинэ утгаа бичнэ үү.'), findsOneWidget);
    expect(b.api.count(post), 0);
    await tester.enterText(field('Жин, кг'), '999');
    await tap(tester, 'Илгээх');
    expect(find.text('Жин 40-300 хооронд байх ёстой.'), findsOneWidget);
    expect(tester.widget<EditableText>(field('Жин, кг')).controller.text, '999');
    b.api.offline = true;
    await tap(tester, 'Илгээх');
    expect(find.text('Илгээх'), findsOneWidget);
    expect(find.text('Жин 40-300 хооронд байх ёстой.'), findsNothing);
    expect(tester.widget<EditableText>(field('Жин, кг')).controller.text, '999');
    expect(find.text(waiting), findsNothing);
    await stop(tester);
  });

  testWidgets('хариу нь замдаа алдагдсан ч сервер хадгалсан бол илгээгдсэн', (tester) async {
    final b = Profile();
    b.api.on(post, (_) {
      b.pending = [change(50, 'club', 'Их Тал', 'Хангарьд')];
      return const Reply(502, null);
    });
    await openMe(tester, b);
    await edit(tester, 'Дэвжээ');
    await tester.enterText(field('Дэвжээ'), 'Хангарьд');
    await tap(tester, 'Илгээх');
    expect(find.text('Илгээх'), findsNothing);
    expect(find.text('Их Тал, шинэ Хангарьд'), findsOneWidget);
    expect(b.api.count(post), 1);
    await stop(tester);
  });

  testWidgets('нутаг: аймаг, сум хамт, зөвхөн өөрчилснөө илгээнэ; утас: 8 орон, шинэ дугаараараа нэвтэрнэ гэж хэлнэ', (tester) async {
    final b = Profile();
    await openMe(tester, b);
    await edit(tester, 'Нутаг');
    await tester.enterText(field('Сум'), 'Жинст');
    await tap(tester, 'Илгээх');
    expect(body(b.api.sent.lastWhere((r) => r.method == 'POST'))['changes'], [
      {'field': 'sum', 'value': 'Жинст'},
    ]);
    expect(find.text('Баянхонгор, Галуут, шинэ Баянхонгор, Жинст'), findsOneWidget);
    await tap(tester, 'Болих');
    await edit(tester, 'Нутаг');
    await tap(tester, 'Баянхонгор');
    await tap(tester, 'Увс');
    await tester.enterText(field('Сум'), 'Тариалан');
    await tap(tester, 'Илгээх');
    expect((body(b.api.sent.lastWhere((r) => r.method == 'POST'))['changes']! as List).length, 2);
    b.pending = [];
    await later(tester, 31);
    await stop(tester);
  });

  testWidgets('утас: шинэ дугаарт код, одоогийн нууц үг; буруу код дэлгэц дээрээ; зөв кодоор л хүсэлт явна', (tester) async {
    final b = Profile()..api.on(phoneCode, (_) => {'message': 'Код илгээлээ.'});
    final ok = b.api.routes[post]!;
    await openMe(tester, b);
    await edit(tester, 'Утас');
    expect(find.textContaining('шинэ дугаараараа нэвтэрнэ'), findsOneWidget);
    await tester.enterText(field('Шинэ дугаар'), '9911');
    await tap(tester, 'Код авах');
    expect(find.text('8 оронтой дугаараа бичнэ үү.'), findsOneWidget);
    await tester.enterText(field('Шинэ дугаар'), '99112233');
    await tap(tester, 'Код авах');
    expect(find.text('Одоогийн нууц үгээ бичнэ үү.'), findsOneWidget);
    expect(b.api.count(phoneCode), 0);
    await tester.enterText(field('Одоогийн нууц үг'), 'password-1');
    await tap(tester, 'Код авах');
    expect(body(b.api.sent.lastWhere((r) => r.method == 'POST')), {'phone': '99112233', 'password': 'password-1'});
    expect(find.textContaining('9911 2233 дугаарт код илгээлээ'), findsOneWidget);
    expect(find.text('Код дахин илгээх'), findsNothing);
    await tap(tester, 'Илгээх');
    expect(find.text('Кодоо бичнэ үү.'), findsOneWidget);
    expect(b.api.count(post), 0);
    b.api.on(post, (_) => const Reply(400, {'message': 'Код буруу эсвэл хугацаа нь дууссан байна.'}));
    await tester.enterText(field('Код'), '9999');
    await tap(tester, 'Илгээх');
    expect(find.text('Код буруу эсвэл хугацаа нь дууссан байна.'), findsOneWidget);
    await tester.pump(const Duration(seconds: 61));
    await tester.pumpAndSettle();
    await tap(tester, 'Код дахин илгээх');
    expect(b.api.count(phoneCode), 2);
    expect(find.text('Код дахин илгээх'), findsNothing);
    b.api.on(post, ok);
    await tester.enterText(field('Код'), '1234');
    await tap(tester, 'Илгээх');
    expect(body(b.api.sent.lastWhere((r) => r.url.path.endsWith('profile-changes') && r.method == 'POST')), {
      'changes': [
        {'field': 'phone', 'value': '99112233'},
      ],
      'code': '1234',
      'password': 'password-1',
    });
    expect(find.text('8811 0000, шинэ 9911 2233'), findsOneWidget);
    await stop(tester);
  });

  testWidgets('утас: буруу нууц үг, интернэтгүй бол код руу шилжихгүй; дугаараа буцаж засна; нууц үггүй бол асуухгүй', (tester) async {
    final b = Profile()..api.on(phoneCode, (_) => const Reply(400, {'message': 'Одоогийн нууц үг буруу байна.'}));
    await openMe(tester, b);
    await edit(tester, 'Утас');
    await tester.enterText(field('Шинэ дугаар'), '99112233');
    await tester.enterText(field('Одоогийн нууц үг'), 'x');
    await tap(tester, 'Код авах');
    expect(find.text('Одоогийн нууц үг буруу байна.'), findsOneWidget);
    b.api.offline = true;
    await tap(tester, 'Код авах');
    expect(find.textContaining('Сервертэй холбогдож'), findsOneWidget);
    expect(find.text('Код авах'), findsOneWidget);
    b.api
      ..offline = false
      ..on(phoneCode, (_) => {'message': 'ok'});
    await tap(tester, 'Код авах');
    await tap(tester, 'Дугаараа засах');
    expect(tester.widget<EditableText>(field('Шинэ дугаар')).controller.text, '99112233');
    await stop(tester);

    final social = Profile()..api.on(phoneCode, (_) => {'message': 'ok'});
    social.data = {...social.data, 'phone': null, 'hasPassword': false};
    await openMe(tester, social);
    await edit(tester, 'Утас');
    expect(find.text('Одоогийн нууц үг'), findsNothing);
    await tester.enterText(field('Шинэ дугаар'), '99112233');
    await tap(tester, 'Код авах');
    expect(body(social.api.sent.lastWhere((r) => r.method == 'POST')), {'phone': '99112233'});
    await stop(tester);
  });

  testWidgets('дугаар зөвшөөрөгдөхөд: шинэ дугаараараа нэвтэрнэ гэж хэлнэ, апп хаалттай байсан ч; нэг л удаа', (tester) async {
    final b = Profile();
    var phone = '88110000';
    final me = b.api.routes['GET /me']!;
    b.api.on('GET /me', (r) async => {...(await me(r))! as Json, 'phone': phone});
    final state = await open(tester, b);
    expect(find.textContaining('дугаараар нэвтэрнэ'), findsNothing);
    phone = '99112233';
    b.data = {...b.data, 'phone': phone, 'phoneChangedAt': '2026-12-28T04:00:00Z'};
    await tester.pump(const Duration(seconds: 31));
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.text(changed), findsOneWidget);
    await tester.tap(find.text('Ойлголоо'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Би').last);
    await tester.pumpAndSettle();
    expect(find.text('Та одоо энэ дугаараар нэвтэрнэ.'), findsOneWidget);
    await later(tester, 31);
    expect(find.text(changed), findsNothing);
    // Апп хаалттай байхад солигдсон
    phone = '99112244';
    final again = AppState(ApiClient(baseUrl: 'http://test', client: b.api.client));
    await again.start();
    expect(again.api.phone, '99112233');
    await state.logout();
    expect(state.api.phone, isNull);
    await stop(tester);
  });

  testWidgets('зөвшөөрвөл шинэ утга; татгалзвал шалтгаантай, дахин засаж болно; хоосон мэдээлэл', (tester) async {
    final b = Profile()..pending = [change(50, 'weight', '118', '121')];
    await openMe(tester, b);
    b
      ..pending = []
      ..rejected = [change(50, 'weight', '118', '121', status: 'rejected', reason: 'Баримт алга')];
    await later(tester, 31);
    expect(find.text('Татгалзсан (121 кг): Баримт алга'), findsOneWidget);
    expect(find.bySemanticsLabel('Жин засах'), findsOneWidget);
    b
      ..rejected = []
      ..data = {...khasbaatar, 'aimag': '', 'weight': 121, 'phone': null};
    await later(tester, 31);
    expect(find.text('121 кг'), findsOneWidget);
    expect(find.text('Оруулаагүй'), findsNWidgets(4));
    await stop(tester);
  });

  testWidgets('ачаалж байна; интернэтгүй үед ч үзэгчийн хэсэг рүү гарна; сэргэхэд дахин оролдоно', (tester) async {
    final slow = Profile()..api.on('GET /bukh/profile', (_) => Completer<Object?>().future);
    await open(tester, slow);
    await tester.tap(find.text('Би').last);
    await tester.pump(const Duration(seconds: 1));
    expect(find.text('Ачаалж байна…'), findsOneWidget);
    await tester.pump(const Duration(seconds: 15));
    await tester.pump();
    await stop(tester);
    final b = Profile();
    await open(tester, b);
    b.api.offline = true;
    await tester.tap(find.text('Би').last);
    await tester.pumpAndSettle();
    expect(find.text('Интернэт алга'), findsOneWidget);
    b.api.offline = false;
    await tap(tester, 'Дахин оролдох');
    expect(find.text('118 кг'), findsOneWidget);
    b.api.offline = true;
    await later(tester, 31);
    expect(find.text('118 кг'), findsOneWidget, reason: 'хуучин мэдээлэл хэвээр');
    await tap(tester, 'Үзэгчийн хэсэг рүү');
    expect(find.byType(Shell), findsOneWidget);
    await stop(tester);
  });

  testWidgets('360 x1.3: хүлээгдэж буй, татгалзсан, засах цонх багтана', (tester) async {
    final b = Profile()
      ..pending = [change(1, 'aimag', 'Баянхонгор', 'Улаанбаатар'), change(2, 'sum', 'Галуут', 'Сонгинохайрхан')]
      ..rejected = [change(3, 'weight', '118', '121', status: 'rejected', reason: 'Эмчийн бичиг хавсаргаагүй байна')];
    await openMe(tester, b, size: const Size(360, 640), textScale: 1.3);
    await edit(tester, 'Жин');
    expect(tester.takeException(), isNull);
    await tester.tapAt(const Offset(180, 10));
    await tester.pumpAndSettle();
    b.pending = [];
    await later(tester, 31);
    await edit(tester, 'Нутаг');
    await tap(tester, 'Илгээх');
    expect(tester.takeException(), isNull);
    await tester.tap(find.bySemanticsLabel('Хаах'));
    await tester.pumpAndSettle();
    b.api.on(phoneCode, (_) => {'message': 'ok'});
    await edit(tester, 'Утас');
    await tester.enterText(field('Шинэ дугаар'), '99112233');
    await tester.enterText(field('Одоогийн нууц үг'), 'password-1');
    await tap(tester, 'Код авах');
    expect(find.text('Дугаараа засах'), findsOneWidget);
    expect(tester.takeException(), isNull);
    await stop(tester);
  });

  group('ажилтан дугаарыг зөвшөөрөхөд', () {
    const both = '8811 0000, шинэ 9911 2233', profile = 'GET /bukh/profile';

    /// "Би" нээлттэй, дугаар нь хянагдаж байгаа. Ажилтан зөвшөөрөөд мэдэгдэл гармагц буцна:
    /// энэ хооронд хуудас өөрийн ээлжээр шинэчлэгдээгүй, өөрөөр хэлбэл мэдэгдэл л шинэчлүүлнэ.
    Future<(Profile, AppState, int)> approve(WidgetTester tester, {void Function(Profile)? before}) async {
      final b = Profile()..pending = [change(50, 'phone', '88110000', '99112233')];
      var phone = '88110000';
      final me = b.api.routes['GET /me']!;
      b.api.on('GET /me', (r) async => {...(await me(r))! as Json, 'phone': phone});
      final state = await open(tester, b);
      await tester.pump(const Duration(seconds: 17)); // /me 30 дахь секундэд, хуудас 22, 27, 32 дахь секундэд
      await tester.tap(find.text('Би').last);
      await tester.pumpAndSettle();
      expect(find.text(both), findsOneWidget);
      await until(tester, () => b.api.count(profile) == 3, seconds: 12);
      await tester.pump(const Duration(milliseconds: 100));
      phone = '99112233';
      b
        ..pending = []
        ..data = {...b.data, 'phone': phone, 'phoneChangedAt': '2026-12-28T04:00:00Z'};
      before?.call(b);
      final asked = b.api.count('GET /me');
      await until(tester, () => b.api.count('GET /me') > asked, seconds: 5);
      final told = b.api.sent.lastIndexWhere((r) => r.url.path == '/api/app/me');
      expect(b.api.sent.take(told).where((r) => r.url.path == '/api/app/bukh/profile').length, 3, reason: 'мэдэгдлээс өмнө хуудас өөрөө шинэчлэгдээгүй');
      await tester.pump(const Duration(milliseconds: 50));
      await tester.pump(const Duration(milliseconds: 50));
      expect(find.text(changed), findsOneWidget);
      return (b, state, b.api.count(profile));
    }

    testWidgets('мэдэгдэл гармагц шинэ дугаар нь харагдана, 30 секунд хүлээхгүй', (tester) async {
      final (_, _, asked) = await approve(tester);
      expect(asked, 4);
      expect(find.text('9911 2233'), findsOneWidget);
      expect(find.text('Та одоо энэ дугаараар нэвтэрнэ.'), findsOneWidget);
      expect(find.text(waiting), findsNothing);
      expect(find.text(both), findsNothing);
      await stop(tester);
    });

    testWidgets('шинэчлэхэд интернэтгүй бол хуудас, нэвтрэлт хэвээр; дараагийн ээлжээр шинэчлэгдэнэ', (tester) async {
      late FutureOr<Object?> Function(http.Request) works;
      final (b, state, asked) = await approve(
        tester,
        before: (b) {
          works = b.api.routes[profile]!;
          b.api.on(profile, (_) => throw http.ClientException('offline'));
        },
      );
      expect(asked, 4, reason: 'оролдсон');
      expect(find.text(both), findsOneWidget);
      expect(find.text('118 кг'), findsOneWidget);
      expect(find.text('Дахин оролдох'), findsNothing);
      expect(state.loggedIn, isTrue);
      expect(state.bukh, isTrue);
      b.api.on(profile, works);
      await later(tester, 6);
      expect(find.text('9911 2233'), findsOneWidget);
      expect(find.text(waiting), findsNothing);
      await stop(tester);
    });
  });

  testWidgets('жин: зөвшөөрсөн, татгалзсан нь хэдхэн секундэд харагдана; хүсэлтгүй бол 30 секунд тутам л асууна', (tester) async {
    final b = Profile()..pending = [change(50, 'weight', '118', '121')];
    await openMe(tester, b);
    expect(find.text('118 кг, шинэ 121 кг'), findsOneWidget);
    b
      ..pending = []
      ..data = {...b.data, 'weight': 121};
    await later(tester, 6);
    expect(find.text('121 кг'), findsOneWidget);
    expect(find.text(waiting), findsNothing);
    final asked = b.api.count('GET /bukh/profile');
    await later(tester, 20);
    expect(b.api.count('GET /bukh/profile'), asked);
    await stop(tester);

    final no = Profile()..pending = [change(50, 'weight', '118', '121')];
    await openMe(tester, no);
    no
      ..pending = []
      ..rejected = [change(50, 'weight', '118', '121', status: 'rejected', reason: 'Баримт алга')];
    await later(tester, 6);
    expect(find.text('Татгалзсан (121 кг): Баримт алга'), findsOneWidget);
    await stop(tester);
  });
}
