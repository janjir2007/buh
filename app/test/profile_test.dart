import 'dart:async';

import 'package:buh_app/screens/shell.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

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
  Json data = {...khasbaatar, 'sum': 'Галуут', 'club': 'Их Тал', 'height': 184, 'weight': 118, 'phone': '88110000'};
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
    await edit(tester, 'Утас');
    expect(find.textContaining('шинэ дугаараараа нэвтэрнэ'), findsOneWidget);
    await tester.enterText(field('Утас'), '9911');
    await tap(tester, 'Илгээх');
    expect(find.text('8 оронтой дугаараа бичнэ үү.'), findsOneWidget);
    expect(b.api.count(post), 2);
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
    await stop(tester);
  });
}
