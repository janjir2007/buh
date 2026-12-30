import 'dart:async';

import 'package:flutter/foundation.dart';

import 'api.dart';
import 'models.dart';

/// "Дүн": нэг тэмцээний даваануудыг нэг нэгээр нь ачаална. 1024 бөхтэй бол нэг даваа 512 хос байж болох тул
/// тогтмол биш, зөвхөн нүүрний тойм (5 секунд тутам) өөрчлөгдсөнийг хэлэхэд дахин ачаална.
class Rounds extends ChangeNotifier {
  final ApiClient api;
  Rounds(this.api);

  int? _id;

  /// Нүүрний тойм: амьд тэмцээн. Хуучин тэмцээнд null.
  LiveTournament? _live;

  /// Ачаалсан хариун дахь тойм
  LiveTournament? _loaded;
  LiveTournament? get tournament => _live ?? _loaded;

  /// Хэрэглэгчийн сонгосон даваа. null: дүнтэй хамгийн сүүлийнх.
  int? _picked;
  String _key = '';
  final _cache = <int, _Entry>{};
  bool _busy = false, _again = false, _disposed = false;
  ApiException? error;

  int? get selected {
    if (_picked != null) return _picked;
    final t = _live;
    if (t == null) return _loaded?.shownRound;
    final r = t.shownRound;
    return r == null ? null : (t.shownDone == 0 && r > 1 ? r - 1 : r);
  }

  RoundInfo? get data => _cache[selected]?.info;

  /// Сонгосон давааны оноолт гарсан эсэх
  bool get isOut {
    final r = selected, shown = tournament?.shownRound;
    return r != null && shown != null && r <= shown;
  }

  void pick(int round) {
    _picked = round;
    error = null;
    notifyListeners();
    unawaited(load());
  }

  /// Нүүрний тойм шинэчлэгдэх бүрд. [id]: аль тэмцээний дүн (амьд, эсвэл сүүлийн дууссан).
  void sync(int? id, LiveTournament? live) {
    if (id != _id) {
      _id = id;
      _picked = null;
      _loaded = null;
      _cache.clear();
      error = null;
    }
    _live = live;
    if (live != null) {
      _key = [
        live.status, live.shownRound, live.shownDone, live.roundConfirmed, live.currentRound, live.finalWinner?.id, //
        for (final m in [...live.live, ...live.next, ...live.lastResults]) '${m.id}:${m.red.id}:${m.blue?.id}:${m.winnerId}',
      ].join('|');
      // Буцаасан дүнг дахин оруулж болно: одоогийн давааны хуучин хуулбарт итгэхгүй
      _cache.forEach((round, e) {
        if (round >= (live.shownRound ?? 0) && e.key != _key) e.stale = true;
      });
    }
  }

  /// Хуудас буцаж нээгдэхэд: хооронд нь юу өөрчлөгдсөнийг мэдэхгүй
  void distrust() {
    for (final e in _cache.values) {
      e.stale = true;
    }
  }

  bool get _fresh {
    final r = selected, e = _cache[r];
    if (e == null || e.stale) return false;
    final live = _live;
    return live == null || (r! < (live.shownRound ?? 0) ? e.info.complete : e.key == _key);
  }

  /// Хэрэгтэй бол сонгосон давааг ачаална. Нэг мөчид нэг л хүсэлт.
  Future<void> load({bool force = false}) async {
    if (force) _cache[selected]?.stale = true;
    if (_busy) {
      _again = true;
      return;
    }
    _busy = true;
    try {
      do {
        _again = false;
        final id = _id, round = selected, key = _key;
        if (id == null || _fresh) break;
        // Гараагүй даваа: хүсэх зүйлгүй. Амьд тэмцээнд оноолтгүй бол мөн адил.
        if (round != null ? tournament != null && !isOut : _live != null) break;
        try {
          final json = asJson(await api.get('/tournaments/$id${round == null ? '' : '?round=$round'}'));
          if (_disposed) return;
          if (id != _id) {
            _again = true;
            continue;
          }
          _loaded = LiveTournament(json);
          final info = RoundInfo(asJson(json['round']));
          if (info.round > 0) _cache[info.round] = _Entry(info, key);
          error = null;
        } on ApiException catch (e) {
          if (_disposed) return;
          // Оноолтыг ажилтан буцааж нуусан: одоогийн даваа руу
          if (e.status == 404 && _picked != null) {
            _picked = null;
          } else {
            error = e;
          }
        }
        notifyListeners();
      } while (_again);
    } finally {
      _busy = false;
    }
  }

  @override
  void dispose() {
    _disposed = true;
    super.dispose();
  }
}

class _Entry {
  final RoundInfo info;

  /// Ачаалах үеийн тоймын төлөв
  final String key;
  bool stale = false;
  _Entry(this.info, this.key);
}
