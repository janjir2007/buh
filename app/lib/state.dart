import 'dart:async';

import 'package:material_ui/material_ui.dart';

import 'api.dart';
import 'clock.dart';
import 'models.dart';

/// Аппын нийтлэг төлөв: нэвтрэлт, идэвхтэй таб, дагадаг бөх, сануулга.
class AppState extends ChangeNotifier {
  final ApiClient api;
  final clock = ServerClock();

  AppState(this.api) {
    api.onUnauthorized = _onUnauthorized;
  }

  final messengerKey = GlobalKey<ScaffoldMessengerState>();

  static const homeTab = 0, matchesTab = 1, wrestlersTab = 2, rankingTab = 3;
  int tab = homeTab;

  bool get loggedIn => api.hasToken;
  List<Followed> follows = const [];
  Set<int> reminders = const {};

  /// Сануулга өөрчлөх бүрд нэмэгдэнэ: түүнээс өмнө илгээсэн жагсаалтын хариуг хаяна
  int _remindersVersion = 0;

  /// Зөвхөн хадгалсан token-г уншина (сүлжээгүй), тиймээс апп шууд нээгдэнэ
  Future<void> start() => api.loadToken();

  /// Нүүрний бүх өгөгдөл. Хувийн хэсэг нь ачаалагдахгүй бол өмнөх нь хэвээр, нүүр өөрөө ажиллана.
  Future<HomeData> loadHome() async {
    final mine = _loadMine();
    try {
      final home = HomeData(asJson(await api.get('/home')));
      clock.sync(home.serverTime);
      return home;
    } finally {
      await mine; // хоёулаа дуусахаас нааш дараагийн ачаалал эхлэхгүй
    }
  }

  Future<void> _loadMine() async {
    final sent = api.token;
    if (sent == null) return;
    final version = _remindersVersion;
    try {
      final [f, r] = await Future.wait([api.get('/me/follows'), api.get('/me/reminders')]);
      if (api.token != sent) return; // хүлээх зуур гарсан эсвэл өөр хүн нэвтэрсэн
      follows = asList(f, Followed.new);
      if (version == _remindersVersion) {
        reminders = asList(r, (j) => Tournament(asJson(j['tournament'])).id).toSet();
      }
      notifyListeners();
    } on ApiException {
      // Өмнөх нь хэвээр
    }
  }

  Future<void> setReminder(int tournamentId, bool on) async {
    final path = '/me/reminders/$tournamentId';
    _remindersVersion++;
    on ? await api.put(path) : await api.delete(path);
    _remindersVersion++;
    reminders = on ? {...reminders, tournamentId} : ({...reminders}..remove(tournamentId));
    notifyListeners();
  }

  Future<void> login(String phone, String password) => _session(api.post('/auth/login', {'phone': phone, 'password': password}));

  /// provider: google | facebook. Token нь одоогоор mock.
  Future<void> socialLogin(String provider, String token) => _session(api.post('/auth/$provider', {'token': token}));

  Future<void> _session(Future<Object?> request) async {
    final token = asJson(await request)['token'];
    if (token is! String || token.isEmpty) throw const ApiException('Серверийн хариу буруу байна.');
    _clearMine();
    await api.setToken(token);
    notifyListeners();
    await _loadMine();
  }

  Future<void> logout() async {
    await api.setToken(null);
    _clearMine();
    notifyListeners();
  }

  void _clearMine() {
    follows = const [];
    reminders = const {};
    _remindersVersion++;
  }

  void _onUnauthorized() {
    _clearMine();
    notifyListeners();
    showMessage('Нэвтрэлтийн хугацаа дууссан. Дахин нэвтэрнэ үү.');
  }

  /// Барилдаан таб: Одоо эсвэл Дүн
  bool showResults = false;

  void goMatches({required bool results}) {
    tab = matchesTab;
    showResults = results;
    notifyListeners();
  }

  void goTab(int index) {
    if (tab == index) return;
    tab = index;
    notifyListeners();
  }

  void showMessage(String text) {
    messengerKey.currentState
      ?..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: Text(text)));
  }
}

class AppScope extends InheritedNotifier<AppState> {
  const AppScope({super.key, required AppState super.notifier, required super.child});

  /// Өөрчлөлтийг сонсоно (дахин зурна)
  static AppState of(BuildContext context) => context.dependOnInheritedWidgetOfExactType<AppScope>()!.notifier!;

  /// Сонсохгүйгээр уншина (товчны үйлдэл, initState)
  static AppState read(BuildContext context) => context.getInheritedWidgetOfExactType<AppScope>()!.notifier!;
}
