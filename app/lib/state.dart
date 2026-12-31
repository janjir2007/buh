import 'dart:async';

import 'package:material_ui/material_ui.dart';

import 'api.dart';
import 'clock.dart';
import 'labels.dart';
import 'models.dart';
import 'theme.dart';

/// Аппын нийтлэг төлөв: нэвтрэлт, идэвхтэй таб, дагадаг бөх, сануулга.
class AppState extends ChangeNotifier {
  final ApiClient api;
  final clock = ServerClock();

  AppState(this.api) {
    api.onUnauthorized = _onUnauthorized;
  }

  final messengerKey = GlobalKey<ScaffoldMessengerState>();

  /// Үзэгчийн доод цэсний дараалал. Бөхчүүд, Чансаа нь таб биш, дэд хуудас.
  static const homeTab = 0, matchesTab = 1, cupTab = 2, ticketsTab = 3, meTab = 4;
  int tab = homeTab;

  /// Бөхийн "Та яллаа!" баярыг харуулсан ялалт: таб солиход дахин цаас унахгүй
  String? celebrated;

  bool get loggedIn => api.hasToken;
  List<Followed> follows = const [];
  Set<int> reminders = const {};

  /// Дагах, сануулга өөрчлөх бүрд нэмэгдэнэ: түүнээс өмнө илгээсэн жагсаалтын хариуг хаяна
  int _mineVersion = 0;

  /// Зөвхөн хадгалсан token-г уншина (сүлжээгүй), тиймээс апп шууд нээгдэнэ. Бөх бол бөхийн хэсэг.
  Future<void> start() async {
    await api.loadToken();
    _inBukh = isWrestler;
  }

  final navigatorKey = GlobalKey<NavigatorState>();

  /// Баталгаажсан бөх эсэх. Зөвхөн сервер тодорхой хэлэхэд өөрчлөгдөнө ([_applyMe]).
  bool get isWrestler => loggedIn && api.wrestlerId != null;
  int? get wrestlerId => api.wrestlerId;

  /// Бөхийн хэсэг нээлттэй байгаа эсэх (үгүй бол үзэгчийн хэсэг)
  bool get bukh => _inBukh && isWrestler;
  bool _inBukh = false;

  /// "Би бөх" хүсэлт нь шийдэгдээгүй
  bool requestPending = false;

  /// Холбоо хүсэлтийг нь шийдсэнийг /me-ээс мэдэх бүрд нэмэгдэнэ: нээлттэй хуудас шууд шинэчилнэ ([Poller.reloadOn])
  final decisions = ValueNotifier(0);

  void enterBukh() {
    if (!isWrestler) return;
    _inBukh = true;
    bukhTab = 0;
    navigatorKey.currentState?.popUntil((r) => r.isFirst);
    notifyListeners();
  }

  void leaveBukh() {
    _inBukh = false;
    tab = homeTab;
    navigatorKey.currentState?.popUntil((r) => r.isFirst);
    notifyListeners();
  }

  /// Бөхийн хэсгийн мэдээлэл: GET /bukh/[path]
  Future<Object?> bukhGet(String path) async {
    try {
      return await api.get('/bukh/$path');
    } on ApiException catch (e) {
      // Эрх нь хаагдсан байж магадгүй: дүгнэлтийг зөвхөн /me гаргана
      if (e.status == 403) unawaited(fetchMe().then<void>((_) {}, onError: (_) {}));
      rethrow;
    }
  }

  int _meSent = 0, _meApplied = 0;

  /// GET /me. Бөхийн эрх нээгдсэн, хаагдсаныг эндээс мэднэ. Алдаа (интернэтгүй, 500 …) эрхэд нөлөөлөхгүй.
  Future<Json> fetchMe() async {
    final token = api.token, no = ++_meSent;
    final me = asJson(await api.get('/me'));
    if (token != null && token == api.token && no > _meApplied) {
      _meApplied = no;
      await _applyMe(me);
    }
    return me;
  }

  Future<void> _applyMe(Json me, {bool login = false}) async {
    // Бүтэн хариу биш бол (өөр сүлжээний нэвтрэх хуудас г.м) юу ч дүгнэхгүй
    if (me['id'] is! num || !me.containsKey('wrestler')) return;
    final id = asJson(me['wrestler'])['id'], was = api.wrestlerId, waited = requestPending;
    requestPending = asJson(me['roleRequest'])['status'] == 'pending';
    final phone = me['phone'] is String ? me['phone']! as String : '', before = api.phone;
    final decided = !login && ((before != null && phone != before) || (waited && !requestPending) || (id is int && was == null));
    if (phone != before) {
      await api.setPhone(phone);
      if (before != null && !login && phone.isNotEmpty) {
        final text = me['hasPassword'] == true
            ? 'Таны дугаар солигдлоо. Одооноос ${phoneText(phone)} дугаараар нэвтэрнэ үү.'
            : 'Таны утасны дугаар ${phoneText(phone)} болж солигдлоо.';
        showMessage(text, action: 'Ойлголоо', onAction: () {});
      }
    }
    if (id is int) {
      if (id != was) await api.setWrestler(id);
      if (login) {
        _inBukh = true;
        bukhTab = 0;
      }
      if (was == null && !login) showMessage('Таны бөхийн эрх нээгдлээ', action: 'Бөхийн хэсэг', onAction: enterBukh);
    } else if (was != null) {
      final inside = bukh;
      await api.setWrestler(null);
      if (inside) leaveBukh();
      showMessage('Таны бөхийн эрх хаагдсан байна. Холбоонд хандана уу.');
    }
    notifyListeners();
    if (decided) decisions.value++;
  }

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

  /// Бөхийн шинэ дугаар руу код. [password]: нууц үггүй бүртгэлд null.
  Future<void> sendPhoneCode(String phone, String? password) => api.post('/bukh/phone-code', {'phone': phone, 'password': ?password});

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
    final reply = asJson(await request), token = reply['token'];
    if (token is! String || token.isEmpty) throw const ApiException('Серверийн хариу буруу байна.');
    _clearMine();
    await api.setToken(token);
    _meApplied = _meSent; // өмнөх хүний хоцорсон хариу
    await _applyMe(asJson(reply['user']), login: true);
    notifyListeners();
    await _loadMine();
  }

  Future<void> logout() async {
    await api.setToken(null);
    _clearMine();
    _leaveMe();
    notifyListeners();
  }

  void _clearMine() {
    follows = const [];
    reminders = const {};
    mineLoaded = false;
    mineError = null;
    _mineVersion++;
    _inBukh = false;
    requestPending = false;
  }

  /// "Би" таб зочинд байхгүй: нээлттэй цонхтой нь хамт хааж, Нүүр рүү
  void _leaveMe() {
    if (tab != meTab) return;
    tab = homeTab;
    navigatorKey.currentState?.popUntil((r) => r.isFirst);
  }

  void _onUnauthorized() {
    if (_inBukh) leaveBukh();
    _clearMine();
    _leaveMe();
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

  /// Бөхийн хэсгийн таб: Нүүр, Тэмцээн, Би
  int bukhTab = 0;

  void goBukhTab(int index) {
    bukhTab = index;
    notifyListeners();
  }

  void goTab(int index) {
    if (tab == index) return;
    tab = index;
    notifyListeners();
  }

  void showMessage(String text, {String? action, VoidCallback? onAction}) {
    messengerKey.currentState
      ?..hideCurrentSnackBar()
      ..showSnackBar(
        SnackBar(
          content: Text(text),
          persist: false,
          duration: Duration(seconds: action == null ? 4 : 12),
          action: action == null ? null : SnackBarAction(label: action, textColor: C.gold, onPressed: onAction!),
        ),
      );
  }
}

class AppScope extends InheritedNotifier<AppState> {
  const AppScope({super.key, required AppState super.notifier, required super.child});

  /// Өөрчлөлтийг сонсоно (дахин зурна)
  static AppState of(BuildContext context) => context.dependOnInheritedWidgetOfExactType<AppScope>()!.notifier!;

  /// Сонсохгүйгээр уншина (товчны үйлдэл, initState)
  static AppState read(BuildContext context) => context.getInheritedWidgetOfExactType<AppScope>()!.notifier!;
}
