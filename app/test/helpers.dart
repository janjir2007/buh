import 'dart:async';
import 'dart:convert';

import 'package:buh_app/api.dart';
import 'package:buh_app/main.dart';
import 'package:buh_app/screens/fan/home_screen.dart';
import 'package:buh_app/state.dart';
import 'package:buh_app/widgets/nav_bar.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

typedef Json = Map<String, Object?>;

Json card(int id, String name, {String title = 'Улсын начин', String aimag = 'Хэнтий'}) => {
  'id': id,
  'name': name,
  'title': {'id': 1, 'name': title, 'level': 'uls'},
  'aimag': aimag,
  'photo': null,
};

final monhon = card(1, 'Э.Мөнгөнхүү');
final burged = card(2, 'С.Бүргэдхүү', aimag: 'Завхан');
final khasbaatar = card(3, 'Ж.Хасбаатар', aimag: 'Баянхонгор');
final undrakh = card(4, 'О.Ундрахбилэг', aimag: 'Өвөрхангай');
final tengis = card(5, 'Д.Тэнгисболд', title: 'Улсын гарьд', aimag: 'Увс');
final chuluun = card(6, 'Т.Чулуунхүү');

Json match(int id, Json red, Json blue, {String status = 'pending', Object? winnerId, String? startedAt}) => {
  'id': id,
  'round': 4,
  'position': id,
  'status': status,
  'bye': false,
  'red': red,
  'blue': blue,
  'winnerId': winnerId,
  'startedAt': startedAt,
  'finishedAt': null,
};

Json tournament({int id = 1, String name = 'Тэнгэрийн цом 2026', String date = '2026-12-28', int daysLeft = 0, String status = 'live'}) => {
  'id': id,
  'name': name,
  'date': date,
  'daysLeft': daysLeft,
  'status': status,
  'currentRound': 4,
  'roundConfirmed': true,
};

final result = match(9, chuluun, tengis, status: 'done', winnerId: 5);
final onNow = match(10, monhon, burged, status: 'live', startedAt: '2026-12-28T04:00:00Z');
final upNext = match(11, khasbaatar, undrakh);

Json live({
  List<Json> live = const [],
  List<Json> next = const [],
  Object? finalWinner,
  bool confirmed = true,
  int? round = 4,
  String status = 'live',
}) => {
  ...tournament(status: status),
  'currentRound': confirmed ? 4 : 5,
  'roundConfirmed': confirmed,
  'wrestlers': 64,
  'remaining': 6,
  'totalRounds': 6,
  'counts': round == null ? null : {'round': round, 'total': 4, 'done': 2, 'live': live.length, 'pending': next.length},
  'live': live,
  'next': next,
  'lastResults': [result],
  'finalWinner': finalWinner,
};

final winterCup = tournament(id: 2, name: 'Өвлийн баярын барилдаан', date: '2027-01-09', daysLeft: 12, status: 'registration');

Json home({Json? live, List<Json>? upcoming, int year = 2026, int currentYear = 2026}) => {
  'serverTime': '2026-12-28T04:08:24.000Z',
  'state': live == null ? 'quiet' : 'live',
  'live': live,
  'upcoming': upcoming ?? [winterCup, tournament(id: 3, name: 'Хаврын цом', date: '2027-03-13', daysLeft: 75, status: 'registration')],
  'lastChampion': {
    'tournament': {'id': 1, 'name': 'Тэнгэрийн цом 2026', 'date': '2026-12-13'},
    'wrestler': tengis,
  },
  'ranking': {
    'year': year,
    'currentYear': currentYear,
    'top': [
      {'rank': 1, 'wrestler': tengis, 'total': 4300},
      {'rank': 2, 'wrestler': card(7, 'Л.Нарансүх'), 'total': 3200},
      {'rank': 3, 'wrestler': card(8, 'Г.Сүлдбаатар'), 'total': 2800},
    ],
  },
};

class Reply {
  final int status;
  final Object? body;
  const Reply(this.status, this.body);
}

/// Хуурамч сервер: "GET /home" гэх мэт түлхүүрээр. Бүртгээгүй зам 404.
class FakeApi {
  final sent = <http.Request>[];
  final routes = <String, FutureOr<Object?> Function(http.Request)>{};
  bool offline = false;

  FakeApi(Json homeData) {
    on('GET /home', (_) => homeData);
    on('GET /me/follows', (_) => <Object>[]);
    on('GET /me/reminders', (_) => <Object>[]);
  }

  void on(String key, FutureOr<Object?> Function(http.Request) handler) => routes[key] = handler;
  int count(String key) => sent.where((r) => _key(r) == key).length;
  static String _key(http.Request r) => '${r.method} ${r.url.path.replaceFirst('/api/app', '')}';

  MockClient get client => MockClient((req) async {
    sent.add(req);
    if (offline) throw http.ClientException('offline');
    final handler = routes[_key(req)];
    final out = handler == null ? Reply(404, {'message': 'Not mocked: ${_key(req)}'}) : await handler(req);
    final reply = out is Reply ? out : Reply(200, out);
    return http.Response.bytes(utf8.encode(jsonEncode(reply.body)), reply.status, headers: {'content-type': 'application/json'});
  });
}

/// Аппыг асаана. Дуусахад нь модыг буулгаж, таймеруудыг зогсооно.
Future<AppState> pumpApp(
  WidgetTester tester,
  FakeApi api, {
  String? token,
  int? wrestlerId,
  Size size = const Size(390, 844),
  double textScale = 1,
  bool settle = true,
  bool motion = false,
}) async {
  FlutterSecureStorage.setMockInitialValues({ApiClient.tokenKey: ?token, ApiClient.wrestlerKey: ?wrestlerId?.toString()});
  tester.view.physicalSize = size;
  tester.view.devicePixelRatio = 1;
  tester.platformDispatcher.textScaleFactorTestValue = textScale;
  // Анимацийг тусад нь ([motion]) шалгана: бусад тест эцсийн байдлыг нь шууд үзнэ
  tester.platformDispatcher.accessibilityFeaturesTestValue = FakeAccessibilityFeatures(disableAnimations: !motion);
  final state = AppState(ApiClient(baseUrl: 'http://test', client: api.client));
  addTearDown(() {
    tester.view.reset();
    tester.platformDispatcher.clearAllTestValues();
  });
  await state.start();
  await tester.pumpWidget(BuhApp(state: state));
  if (settle && motion) {
    // Төгсгөлгүй хөдөлгөөнтэй хуудас хэзээ ч "тогтохгүй"
    await tester.pump(const Duration(milliseconds: 100));
    await tester.pump(const Duration(seconds: 3));
  } else if (settle) {
    await tester.pumpAndSettle();
  }
  return state;
}

/// [done] болтол 50 мс-ээр урагшилна
Future<void> until(WidgetTester tester, bool Function() done, {int seconds = 10}) async {
  for (var i = 0; i < seconds * 20 && !done(); i++) {
    await tester.pump(const Duration(milliseconds: 50));
  }
  expect(done(), isTrue, reason: '$seconds секундэд болсонгүй');
}

/// Дэлгэцийн доор байгаа бол харагдтал нь гүйлгэнэ
Future<void> seek(WidgetTester tester, String text) async {
  if (find.text(text).evaluate().isEmpty) {
    await tester.scrollUntilVisible(find.text(text), 100, scrollable: find.byType(Scrollable).first);
    await tester.pumpAndSettle();
  }
}

/// Нүүрний хоёр товчноос: Бөхчүүд, Чансаа
Future<void> openPage(WidgetTester tester, String label, {bool settle = true}) async {
  final link = find.descendant(of: find.byType(HomeLinks), matching: find.text(label));
  if (link.evaluate().isEmpty) await tester.scrollUntilVisible(link, 100, scrollable: find.byType(Scrollable).first);
  await tester.ensureVisible(link);
  await tester.pump();
  await tester.tap(link);
  if (settle) {
    await tester.pumpAndSettle();
  } else {
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 50));
  }
}

/// Доод цэсний "Би": нэвтэрсэн бол миний хуудас, зочин бол нэвтрэх
final meTab = find.descendant(of: find.byType(NavBar), matching: find.text('Би'));
