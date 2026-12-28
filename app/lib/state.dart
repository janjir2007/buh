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

  /// Дагах, сануулга өөрчлөх бүрд нэмэгдэнэ: түүнээс өмнө илгээсэн жагсаалтын хариуг хаяна
  int _mineVersion = 0;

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

  /// Дагадаг бөх, сануулга. Алдаа гарвал өмнөх нь хэвээр, [mineError]-т.
  Future<void> loadMine() => _loadMine();

  /// Илгээсэн хүсэлтийн тоо, [follows] хэд дэх хүсэлтийн хариу вэ (0 = хараахан ирээгүй).
  int mineSent = 0, mineAnswer = 0;
  Future<void>? _mineRunning;
  (String, int)? _mineKey;

  bool mineLoaded = false;
  ApiException? mineError;

  /// Нүүр, Миний хуудас, ялалтын ажиглалт зэрэг дуудвал нэг л хүсэлт явна
  Future<void> _loadMine() {
    final token = api.token;
    if (token == null) return Future.value();
    final key = (token, _mineVersion);
    final running = _mineRunning;
    if (running != null && _mineKey == key) return running;
    _mineKey = key;
    late final Future<void> run;
    run = _fetchMine(token, _mineVersion).whenComplete(() {
      if (identical(_mineRunning, run)) _mineRunning = null;
    });
    return _mineRunning = run;
  }

  Future<void> _fetchMine(String sent, int version) async {
    final no = ++mineSent;
    try {
      final [f, r] = await Future.wait([api.get('/me/follows'), api.get('/me/reminders')]);
      if (api.token != sent) return; // хүлээх зуур гарсан эсвэл өөр хүн нэвтэрсэн
      mineError = null;
      mineLoaded = true;
      if (version == _mineVersion) {
        follows = asList(f, Followed.new);
        mineAnswer = no;
        reminders = asList(r, (j) => Tournament(asJson(j['tournament'])).id).toSet();
      }
    } on ApiException catch (e) {
      if (api.token != sent) return;
      mineError = e;
    }
    notifyListeners();
  }

  bool isFollowing(int wrestlerId) => follows.any((f) => f.wrestler.id == wrestlerId);

  /// Товч шууд солигдоно, сервер хүлээж аваагүй бол буцна
  Future<void> setFollow(WrestlerCard w, bool on) async {
    final token = api.token;
    void show(bool on) {
      _mineVersion++;
      final rest = follows.where((f) => f.wrestler.id != w.id);
      follows = on ? (isFollowing(w.id) ? follows : [...rest, Followed.now(w)]) : rest.toList();
      notifyListeners();
    }

    show(on);
    try {
      on ? await api.put('/me/follows/${w.id}') : await api.delete('/me/follows/${w.id}');
      _mineVersion++;
    } on ApiException {
      if (api.token == token) show(!on);
      rethrow;
    }
  }

  Future<void> setReminder(int tournamentId, bool on) async {
    final path = '/me/reminders/$tournamentId';
    _mineVersion++;
    on ? await api.put(path) : await api.delete(path);
    _mineVersion++;
    reminders = on ? {...reminders, tournamentId} : ({...reminders}..remove(tournamentId));
    notifyListeners();
  }

  Future<void> login(String phone, String password) => _session(api.post('/auth/login', {'phone': phone, 'password': password}));

  /// Бүртгүүлэх, нууц үг сэргээх код (SMS) илгээнэ
  Future<void> sendCode(String phone, {required bool register}) => api.post('/auth/${register ? 'register' : 'reset'}/code', {'phone': phone});

  Future<void> register({required String name, required String phone, required String password, required String code}) =>
      _session(api.post('/auth/register', {'name': name, 'phone': phone, 'password': password, 'code': code}));

  Future<void> resetPassword({required String phone, required String password, required String code}) =>
      _session(api.post('/auth/reset', {'phone': phone, 'password': password, 'code': code}));

  /// Нууц үггүй (Google, Facebook) бүртгэлд [password] хэрэггүй
  Future<void> deleteAccount([String? password]) async {
    await api.delete('/me', password == null ? null : {'password': password});
    await logout();
    showMessage('Таны бүртгэл устлаа.');
  }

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
    mineLoaded = false;
    mineError = null;
    _mineVersion++;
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
