import 'dart:async';

import 'package:flutter/widgets.dart';

import 'models.dart';
import 'screens/fan/winner_screen.dart';
import 'state.dart';

/// Энэ тэмдэгтэй дэлгэц (нэвтрэх, "Би бөх") нээлттэй байхад юу ч дээр нь гарч ирэхгүй
const noInterrupt = RouteSettings(arguments: #noInterrupt);

/// Дагасан бөх ялахад "Яллаа!" дэлгэцийг гаргана, аль ч таб, хуудас дээр.
/// - Зөвхөн апп нээлттэй байхад гарсан шинэ ялалт. Апп нээх, буцаж ирэх, нэвтрэх, шинээр дагах үеийн
///   эхний хариу нь суурь: тэнд байгаа ялалт хуучин гэж тооцогдоно.
/// - Бөхийн нэг барилдаанд нэг л удаа. Олон бол ээлжлэн, эрт ялсан нь эхэндээ.
/// - Бөхийн хэсэг нээлттэй үед огт гарахгүй, хураагдахгүй. Бөхийн өөрийнх нь ялалтад хэзээ ч гарахгүй (өөрийнх нь нүүрт байгаа).
/// - Бичиж байхад, [noInterrupt] дэлгэц дээр хүлээнэ. Дүн буцаагдвал хаана.
class WinnerWatch with WidgetsBindingObserver {
  WinnerWatch(this._state);

  final AppState _state;
  late final routes = _Routes(_soon);

  /// Интернэт тасарч байгаад сэргэхэд үүнээс өмнөх ялалт хуучин
  static const _fresh = Duration(minutes: 5);
  static const _typingPause = Duration(seconds: 10);

  final _seen = <(int, int)>{};
  final _known = <int>{};
  final _queue = <WinView>[];
  WinView? _open;
  Route<void>? _route;

  String? _token;
  int _answer = 0;

  /// Үүнээс өмнө илгээсэн хүсэлтийн хариу хуучирсан (апп ард орохоос өмнөх)
  int _staleUpTo = 0;
  bool _front = true, _bukh = false, _disposed = false;
  Timer? _next, _typing;
  TextEditingController? _field;

  void start() {
    WidgetsBinding.instance.addObserver(this);
    FocusManager.instance.addListener(_focusChanged);
    _state.addListener(_changed);
    _changed();
  }

  void dispose() {
    _disposed = true;
    _next?.cancel();
    _typing?.cancel();
    _field?.removeListener(_typed);
    _state.removeListener(_changed);
    FocusManager.instance.removeListener(_focusChanged);
    WidgetsBinding.instance.removeObserver(this);
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.inactive) return;
    final front = state == AppLifecycleState.resumed;
    if (front == _front) return;
    _front = front;
    _next?.cancel();
    if (front) {
      _poll();
    } else {
      _forget();
    }
  }

  /// Одоогоос өмнөх бүх ялалт хуучин: дараагийн хариу нь шинэ суурь
  void _forget() {
    _staleUpTo = _state.mineSent;
    _known.clear();
    _queue.clear();
  }

  /// Гар нээгдэх, хаагдах
  @override
  void didChangeMetrics() => _soon();

  void _changed() {
    if (_state.api.token != _token) {
      _token = _state.api.token;
      _seen.clear();
      _forget();
      _next?.cancel();
      _close();
    }
    if (_state.bukh != _bukh) {
      _bukh = _state.bukh;
      _forget();
      _close();
      _schedule(Duration.zero);
    }
    if (!_state.loggedIn || !_front || _bukh || _state.mineAnswer == _answer) return;
    _answer = _state.mineAnswer;
    if (_answer <= _staleUpTo) {
      _schedule(Duration.zero);
      return;
    }
    _read();
    _schedule();
  }

  // Нүүр 5 секунд тутам өөрөө ачаалдаг: хариу бүрээс хойш 6 секунд тоолох тул тэнд давхар хүсэлт явахгүй
  void _schedule([Duration? wait]) {
    _next?.cancel();
    if (_disposed || !_front || _bukh || !_state.loggedIn || _state.follows.isEmpty) return;
    final fighting = _open != null || _state.follows.any((f) => f.state != null && f.state != 'out');
    _next = Timer(wait ?? Duration(seconds: fighting ? 6 : 30), _poll);
  }

  Future<void> _poll() async {
    final before = _state.mineAnswer;
    await _state.loadMine();
    if (_state.mineAnswer == before) _schedule(); // алдаа гарсан
  }

  void _read() {
    final current = <(int, int)>{};
    final found = <WinView>[];
    final now = _state.clock.now;
    for (final f in _state.follows) {
      if (f.wrestler.id == _state.wrestlerId) continue;
      final baseline = _known.add(f.wrestler.id);
      for (final (i, win) in f.today.indexed) {
        final key = (win.matchId, f.wrestler.id);
        current.add(key);
        if (!_seen.add(key) || baseline) continue;
        final at = win.finishedAt;
        if (now != null && at != null && now.difference(at) > _fresh) continue;
        found.add(WinView(f.wrestler, win, i + 1));
      }
    }
    _known.retainAll(_state.follows.map((f) => f.wrestler.id).toSet());
    _queue.removeWhere((w) {
      final undone = !current.contains(w.key);
      if (undone) _seen.remove(w.key); // хараагүй тул дахин ялбал гарна
      return undone;
    });
    found.sort((a, b) => (a.win.finishedAt ?? DateTime(0)).compareTo(b.win.finishedAt ?? DateTime(0)));
    _queue.addAll(found);
    if (_open case final open? when !current.contains(open.key)) _close();
    _soon();
  }

  void _focusChanged() {
    final field = FocusManager.instance.primaryFocus?.context?.findAncestorStateOfType<EditableTextState>()?.widget.controller;
    if (identical(field, _field)) return;
    _field?.removeListener(_typed);
    _field = field?..addListener(_typed);
    _typing?.cancel();
    if (field == null) {
      _soon();
    } else {
      _typed();
    }
  }

  void _typed() {
    _typing?.cancel();
    _typing = Timer(_typingPause, _soon);
  }

  bool get _busy {
    final view = routes.navigator == null ? null : View.maybeOf(routes.navigator!.context);
    final keyboard = (view?.viewInsets.bottom ?? 0) > 0;
    return keyboard || (_field != null && (_typing?.isActive ?? false)) || routes.blocked;
  }

  // Дэлгэц солигдож, зурагдаж байх дундуур шинэ дэлгэц нээхгүй
  bool _waiting = false;
  void _soon() {
    if (_queue.isEmpty || _waiting || _disposed) return;
    _waiting = true;
    WidgetsBinding.instance
      ..addPostFrameCallback((_) {
        _waiting = false;
        _show();
      })
      ..scheduleFrame();
  }

  void _show() {
    final navigator = routes.navigator;
    if (_disposed || !_front || _bukh || navigator == null || _open != null || _busy) return;
    _queue.removeWhere((w) => !_state.isFollowing(w.wrestler.id));
    if (_queue.isEmpty) return;
    final win = _open = _queue.removeAt(0);
    final route = _route = WinnerScreen.route(
      win,
      still: MediaQuery.disableAnimationsOf(navigator.context),
      onNext: () {
        navigator.popUntil((r) => r.isFirst);
        _state.goMatches(results: win.win.last);
      },
    );
    unawaited(
      navigator.push(route).then((_) {
        if (identical(_route, route)) _closed();
      }),
    );
  }

  void _close() {
    final route = _route;
    if (route == null) return;
    _closed();
    if (route.isCurrent) {
      route.navigator?.pop();
    } else if (route.isActive) {
      route.navigator?.removeRoute(route);
    }
  }

  void _closed() {
    _open = null;
    _route = null;
    _soon();
  }
}

/// Нээлттэй дэлгэцүүд: дээр нь цонх байсан ч доорх "Би бөх"-ийг мэднэ
class _Routes extends NavigatorObserver {
  _Routes(this._onChange);
  final VoidCallback _onChange;
  final _open = <Route<dynamic>>{};

  bool get blocked => _open.any((r) => identical(r.settings.arguments, noInterrupt.arguments));

  @override
  void didPush(Route<dynamic> route, Route<dynamic>? previousRoute) => _open.add(route);

  @override
  void didPop(Route<dynamic> route, Route<dynamic>? previousRoute) => _gone(route);

  @override
  void didRemove(Route<dynamic> route, Route<dynamic>? previousRoute) => _gone(route);

  @override
  void didReplace({Route<dynamic>? newRoute, Route<dynamic>? oldRoute}) {
    if (newRoute != null) _open.add(newRoute);
    if (oldRoute != null) _gone(oldRoute);
  }

  void _gone(Route<dynamic> route) {
    _open.remove(route);
    _onChange();
  }
}

/// Нэг ялалтыг харуулахад хэрэгтэй бүхэн. [count]: өнөөдөр хэд дэх ялалт.
class WinView {
  final WrestlerCard wrestler;
  final Win win;
  final int count;
  const WinView(this.wrestler, this.win, this.count);

  (int, int) get key => (win.matchId, wrestler.id);
}
