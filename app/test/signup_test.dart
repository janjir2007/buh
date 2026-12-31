import 'dart:async';

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'bukh_test.dart' show Bukh, later, normal, open;
import 'helpers.dart';
import 'login_test.dart' show body, stop, tap;

Json status(String s, {String reason = '', bool canCancel = false}) => {'status': s, 'reason': reason, 'canCancel': canCancel};
final pending = status('pending', canCancel: true), approved = status('approved', canCancel: true);

Json cup(
  int id,
  String name, {
  String registration = 'open',
  Object? entry,
  int registered = 87,
  int size = 128,
  String date = '2027-01-09',
  String state = 'registration',
}) => {
  ...tournament(id: id, name: name, date: date, daysLeft: 12, status: state),
  'location': 'Бөхийн өргөө',
  'registration': registration,
  'registrationOpensAt': '2027-02-15',
  'registered': registered,
  'size': size,
  'entry': entry,
};

/// Нэг тэмцээний бүртгэлтэй хуурамч сервер: upcoming, entries хоёр ижил төлөвтэй
class Signup extends Bukh {
  Object? entry;
  String registration = 'open', state = 'registration';
  List<Json> others = [], past = [];
  int registered = 87;
  Signup([this.entry]) : super(normal()) {
    api.on(
      'GET /bukh/tournaments',
      (_) => [cup(2, 'Өвлийн баярын барилдаан', registration: registration, entry: entry, registered: registered, state: state), ...others],
    );
    api.on(
      'GET /bukh/entries',
      (_) => [
        if (entry != null) {...entry! as Json, 'tournament': tournament(id: 2, name: 'Өвлийн баярын барилдаан', date: '2027-01-09', status: state)},
        ...past,
      ],
    );
    api.on('POST /bukh/tournaments/2/entry', (_) => Reply(201, entry = pending));
    api.on('DELETE /bukh/tournaments/2/entry', (_) {
      entry = null;
      return {'message': 'ok'};
    });
  }
}

const askTitle = 'Тэмцээнээс болих уу?', path = '/bukh/tournaments/2/entry';

Future<void> openTab(WidgetTester tester, Bukh b, {Size size = const Size(390, 844), double textScale = 1}) async {
  await open(tester, b, size: size, textScale: textScale);
  await tester.tap(find.text('Тэмцээн').last);
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('нээлттэй: огноо, газар, тоо; сервер баталсны дараа л хүсэлт илгээлээ; хүлээгдэж буйг асуулгүй болино', (tester) async {
    final b = Signup();
    final reply = Completer<void>();
    b.api.on('POST $path', (_) async {
      await reply.future;
      return Reply(201, b.entry = pending);
    });
    await openTab(tester, b);
    for (final t in ['Бүртгэл нээлттэй', '9', '1-р сар', 'Бямба, Бөхийн өргөө', '87 бөх бүртгүүлсэн', '128 хүртэл']) {
      expect(find.text(t), findsOneWidget, reason: t);
    }
    expect(find.text('Миний тэмцээн'), findsNothing);
    await tester.tap(find.text('Бүртгүүлэх'));
    await tester.pump(const Duration(seconds: 1));
    expect(find.text('Илгээж байна…'), findsOneWidget);
    expect(find.text('Хүсэлт илгээлээ'), findsNothing);
    reply.complete();
    await tester.pumpAndSettle();
    expect(find.text('Хүсэлт илгээлээ'), findsOneWidget);
    expect(find.text('Холбоо зөвшөөрөхийг хүлээж байна'), findsOneWidget);
    await tap(tester, 'Болих');
    expect(find.text(askTitle), findsNothing);
    expect(find.text('Бүртгүүлэх'), findsOneWidget);
    expect(body(b.api.sent.lastWhere((r) => r.method == 'DELETE')), {'status': 'pending'});
    await stop(tester);
  });

  testWidgets('зөвшөөрсөн: "Миний тэмцээн"-д; болихоос өмнө асууна, "Үгүй" бол юу ч илгээхгүй', (tester) async {
    final b = Signup(approved);
    await openTab(tester, b);
    expect(find.text('Бүртгэл нээлттэй'), findsNothing);
    expect(find.text('Зөвшөөрсөн'), findsOneWidget);
    await tap(tester, 'Болих');
    expect(find.text(askTitle), findsOneWidget);
    await tap(tester, 'Үгүй, барилдана');
    expect(b.api.count('DELETE $path'), 0);
    await tap(tester, 'Болих');
    await tester.tapAt(const Offset(200, 20));
    await tester.pumpAndSettle();
    expect(find.text(askTitle), findsNothing);
    expect(b.api.count('DELETE $path'), 0, reason: 'гадна нь дарвал үгүй');
    await tap(tester, 'Болих');
    await tap(tester, 'Тийм, болино');
    expect(body(b.api.sent.lastWhere((r) => r.method == 'DELETE')), {'status': 'approved'});
    expect(find.text('Бүртгүүлэх'), findsOneWidget);
    await stop(tester);
  });

  testWidgets('нүүрнээс мөн адил асууна; оноолтын дараа болих товчгүй, холбоонд хандана', (tester) async {
    final b = Bukh(normal(entry: approved))..api.on('DELETE $path', (_) => {'message': 'ok'});
    await open(tester, b);
    await tap(tester, 'Болих');
    expect(find.text(askTitle), findsOneWidget);
    expect(b.api.count('DELETE $path'), 0);
    b.view = normal();
    await tap(tester, 'Тийм, болино');
    expect(b.api.count('DELETE $path'), 1);
    expect(find.text('Бүртгүүлэх'), findsOneWidget);
    b.view = normal(entry: status('approved'), registration: 'closed');
    await later(tester, 31);
    expect(find.text('Болих'), findsNothing);
    expect(find.textContaining('холбоонд хандана уу'), findsOneWidget);
    await stop(tester);

    final after = Signup(status('approved'))..registration = 'closed';
    after.state = 'closed';
    await openTab(tester, after);
    expect(find.text('Зөвшөөрсөн'), findsOneWidget);
    expect(find.text('Болих'), findsNothing);
    expect(find.textContaining('холбоонд хандана уу'), findsOneWidget);
    await stop(tester);
  });

  testWidgets('дарах хооронд зөвшөөрсөн, оноолт хийгдсэн бол 409: учрыг хэлж, шинэ төлөвийг харуулна', (tester) async {
    final b = Signup(pending);
    b.api.on('DELETE $path', (_) {
      b.entry = approved;
      return const Reply(409, {'message': 'Таны бүртгэл өөрчлөгдсөн байна. Шалгаад дахин оролдоно уу.'});
    });
    await openTab(tester, b);
    await tester.tap(find.text('Болих'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.text('Таны бүртгэл өөрчлөгдсөн байна. Шалгаад дахин оролдоно уу.'), findsOneWidget);
    await tester.pumpAndSettle();
    expect(find.text('Зөвшөөрсөн'), findsOneWidget);
    await stop(tester);
  });

  testWidgets('татгалзсан, хассан: шалтгаантай, дахин бүртгүүлнэ; дүүрсэн бол товчгүй; хаагдсан бол "Миний тэмцээн"-д', (tester) async {
    for (final (s, title, pill) in [
      ('rejected', 'Хүсэлтээс татгалзсан', 'Татгалзсан'),
      ('withdrawn', 'Холбоо таныг тэмцээнээс хассан', 'Холбоо хассан'),
    ]) {
      final b = Signup(status(s, reason: 'Үзлэгт ороогүй'));
      await openTab(tester, b);
      for (final t in [title, 'Үзлэгт ороогүй', 'Бүртгүүлэх']) {
        expect(find.text(t), findsOneWidget, reason: t);
      }
      b.registered = 128;
      await later(tester, 31);
      expect(find.text('Бүртгүүлэх'), findsNothing);
      expect(find.text('Бөхийн тоо дүүрсэн'), findsOneWidget);
      b.registration = 'closed';
      await later(tester, 31);
      expect(find.text(pill), findsOneWidget);
      expect(find.text('Үзлэгт ороогүй'), findsOneWidget);
      expect(find.text('Болих'), findsNothing);
      await stop(tester);
    }
  });

  testWidgets('удахгүй нээгдэх; болсон, цуцлагдсан тэмцээн; тэмцээнгүй', (tester) async {
    final b = Signup()
      ..others = [cup(3, 'Хаврын цом', registration: 'opens_later', date: '2027-03-13')]
      ..past = [
        {...status('approved'), 'tournament': tournament(id: 5, name: 'Намрын цом', date: '2026-10-03', status: 'finished')},
        {...status('approved'), 'tournament': tournament(id: 6, name: 'Залуусын цом', date: '2027-01-20', status: 'cancelled')},
      ];
    await openTab(tester, b);
    for (final t in ['Удахгүй нээгдэнэ', 'Хаврын цом', 'Бүртгэл 2-р сарын 15-нд', 'Дууссан', 'Тэмцээн цуцлагдсан']) {
      expect(find.text(t, skipOffstage: false), findsOneWidget, reason: t);
    }
    await stop(tester);
    final none = Bukh(normal())
      ..api.on('GET /bukh/tournaments', (_) => <Json>[])
      ..api.on('GET /bukh/entries', (_) => <Json>[]);
    await openTab(tester, none);
    expect(find.text('Одоогоор тэмцээн алга'), findsOneWidget);
    await stop(tester);
  });

  testWidgets('ачаалж байна; интернэтгүй, дахин оролдох; дараа нь тасарвал хуучин мэдээлэл хэвээр, илгээгдсэнгүй', (tester) async {
    final b = Signup()..api.on('GET /bukh/tournaments', (_) => Completer<Object?>().future);
    await open(tester, b);
    await tester.tap(find.text('Тэмцээн').last);
    await tester.pump(const Duration(seconds: 1));
    expect(find.text('Ачаалж байна…'), findsOneWidget);
    await tester.pump(const Duration(seconds: 15));
    await tester.pump();
    expect(find.text('Интернэт алга'), findsOneWidget);
    await stop(tester);

    final off = Signup();
    await open(tester, off);
    off.api.offline = true;
    await tester.tap(find.text('Тэмцээн').last);
    await tester.pumpAndSettle();
    expect(find.text('Интернэт алга'), findsOneWidget);
    off.api.offline = false;
    await tap(tester, 'Дахин оролдох');
    expect(find.text('Бүртгүүлэх'), findsOneWidget);
    off.api.offline = true;
    await tap(tester, 'Бүртгүүлэх');
    expect(find.text('Бүртгүүлэх'), findsOneWidget);
    expect(find.text('Хүсэлт илгээлээ'), findsNothing);
    expect(find.textContaining('Дахин дарна уу.'), findsOneWidget);
    await later(tester, 31);
    expect(off.api.count('POST $path'), 1, reason: 'өөрөө дахин илгээхгүй');
    await stop(tester);
  });

  testWidgets('360 x1.3: бүх төлөв, асуулт багтана', (tester) async {
    for (final e in [null, pending, approved, status('approved'), status('rejected', reason: 'Эмчийн үзлэгт ороогүй тул холбоо татгалзсан')]) {
      final b = Signup(e)
        ..others = [cup(3, 'Улсын их баяр наадмын хүчит бөхийн барилдаан', registration: 'opens_later')]
        ..past = [
          {
            ...status('withdrawn', reason: 'Эмчийн үзлэгт ороогүй'),
            'tournament': tournament(id: 6, name: 'Улсын аварга шалгаруулах тэмцээн', status: 'closed'),
          },
        ];
      await openTab(tester, b, size: const Size(360, 640), textScale: 1.3);
      if (e == approved) {
        await tap(tester, 'Болих');
        expect(find.text(askTitle), findsOneWidget);
        await tap(tester, 'Үгүй, барилдана');
      }
      await tester.drag(find.byType(Scrollable).hitTestable().first, const Offset(0, -3000));
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      await stop(tester);
    }
  });

  testWidgets('бүртгэлийн хариу хэдхэн секундэд: Тэмцээн, Нүүр', (tester) async {
    final b = Signup(pending);
    await openTab(tester, b);
    expect(find.text('Хүсэлт илгээлээ'), findsOneWidget);
    b.entry = approved;
    await later(tester, 6);
    expect(find.text('Зөвшөөрсөн'), findsOneWidget);
    expect(find.text('Хүсэлт илгээлээ'), findsNothing);
    await stop(tester);

    final home = Bukh(normal(entry: pending));
    await open(tester, home);
    expect(find.text('Бүртгүүлэх хүсэлт явлаа'), findsOneWidget);
    home.view = normal(entry: status('rejected', reason: 'Үзлэгт ороогүй'));
    await later(tester, 6);
    expect(find.text('Хүсэлтээс татгалзсан'), findsOneWidget);
    await stop(tester);
  });
}
