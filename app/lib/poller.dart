import 'dart:async';

import 'package:flutter/widgets.dart';

import 'api.dart';

/// Нэг хуудсын өгөгдлийг тогтмол шинэчилнэ.
/// - Өмнөх хүсэлт дуусаагүй байхад шинийг эхлүүлэхгүй.
/// - Алдаа гарвал сүүлийн өгөгдөл хэвээр, хажууд нь [error].
/// - Апп ард орсон эсвэл хуудас харагдахгүй бол зогсоно, буцаж ирмэгц шууд ачаална.
class Poller<T> extends ChangeNotifier with WidgetsBindingObserver {
  Poller(this._load, {required this.every}) {
    WidgetsBinding.instance.addObserver(this);
  }

  final Future<T> Function() _load;

  /// Дараагийн ачаалал хүртэлх хугацаа, сүүлийн өгөгдлөөс хамаарна
  final Duration Function(T? data) every;

  T? data;
  ApiException? error;

  bool _visible = false, _front = true, _again = false, _disposed = false;
  Future<void>? _running;
  Timer? _timer;

  bool get _active => _visible && _front && !_disposed;

  /// Хуудас харагдаж байгаа эсэх (идэвхтэй таб)
  set visible(bool value) {
    if (_visible == value) return;
    _visible = value;
    _changed();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    // inactive: дуудлага, мэдэгдлийн самбар. Дэлгэц харагдсаар байгаа тул зогсоохгүй.
    if (state == AppLifecycleState.inactive) return;
    final front = state == AppLifecycleState.resumed;
    if (_front == front) return;
    _front = front;
    _changed();
  }

  void _changed() {
    _timer?.cancel();
    if (!_active) return;
    // Ард орохоос өмнө эхэлсэн хүсэлт хуучин мэдээлэл авчирч болно: дуусмагц нь дахин ачаална
    if (_running != null) {
      _again = true;
    } else {
      unawaited(refresh());
    }
  }

  /// Энэ мөчөөс хойшхи мэдээлэл авчирна: явж байгаа хүсэлтийг хүлээгээд дахин ачаална
  Future<void> reload() async {
    if (_running != null) await _running;
    if (!_disposed) await refresh();
  }

  /// Одоо ачаална. Аль хэдийн ачаалж байвал түүнийг нь хүлээнэ.
  Future<void> refresh() => _running ??= _run();

  Future<void> _run() async {
    _timer?.cancel();
    // _running оноогдсоны дараа эхэлнэ
    await null;
    try {
      final value = await _load();
      if (_disposed) return;
      data = value;
      error = null;
    } on ApiException catch (e) {
      error = e;
    } catch (e, stack) {
      FlutterError.reportError(FlutterErrorDetails(exception: e, stack: stack, library: 'buh poller'));
      error = const ApiException('Алдаа гарлаа. Дахин оролдоно уу.');
    } finally {
      _running = null;
    }
    if (_disposed) return;
    notifyListeners();
    if (!_active) return;
    final again = _again;
    _again = false;
    _timer = Timer(again ? Duration.zero : every(data), refresh);
  }

  @override
  void dispose() {
    _disposed = true;
    _timer?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }
}
