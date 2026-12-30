import 'dart:async';

import 'package:flutter/foundation.dart';

import 'api.dart';

/// Хуудаслалттай жагсаалт: доош гүйлгэхэд дараагийн хуудас. Хайлт солигдоход хоцорч ирсэн хариуг хаяна.
class Paged<T> extends ChangeNotifier {
  /// (энэ хуудсын мөрүүд, цааш байгаа эсэх)
  final Future<(List<T>, bool)> Function(int page) _fetch;
  final int Function(T) id;
  Paged(this._fetch, {required this.id});

  /// null: нэг ч удаа амжилттай ачаалаагүй
  List<T>? items;
  bool more = false, busy = false;
  ApiException? error;

  /// [error] аль хуудсыг ачаалахад гарсан
  int failedPage = 0;
  int _page = 0, _run = 0;
  bool _disposed = false;

  /// Эхнээс нь. [keep]: ижил жагсаалтыг шинэчилж байна, алдаа гарвал хуучин нь үлдэнэ.
  Future<void> reload({bool keep = false}) => _load(1, keep: keep);

  Future<void> next() async {
    if (!busy && more) await _load(_page + 1, keep: true);
  }

  Future<void> _load(int page, {required bool keep}) async {
    final run = ++_run;
    busy = true;
    error = null;
    // build дотроос дуудагдаж болно
    scheduleMicrotask(_tell);
    try {
      final (rows, rest) = await _fetch(page);
      if (run != _run) return;
      final old = page == 1 ? <T>[] : items!;
      // Хооронд нь жагсаалт өөрчлөгдвөл нэг мөр хоёр хуудсанд гарч болно
      final seen = old.map(id).toSet();
      items = [...old, ...rows.where((r) => seen.add(id(r)))];
      more = rest && rows.isNotEmpty;
      _page = page;
    } on ApiException catch (e) {
      if (run != _run) return;
      error = e;
      failedPage = page;
      if (!keep) items = null;
    }
    busy = false;
    _tell();
  }

  void _tell() {
    if (!_disposed) notifyListeners();
  }

  @override
  void dispose() {
    _disposed = true;
    _run++;
    super.dispose();
  }
}
