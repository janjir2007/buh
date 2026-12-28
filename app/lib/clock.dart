/// Серверийн цаг. Утасны цаг буруу, эсвэл дундаа өөрчлөгдсөн ч нөлөөлөхгүй:
/// сүүлийн хариуны serverTime дээр Stopwatch-ийн хугацааг нэмнэ.
class ServerClock {
  ServerClock({Duration Function()? ticks}) : _ticks = ticks ?? (Stopwatch()..start()).elapsedNow;

  final Duration Function() _ticks;
  DateTime? _server;
  Duration _at = Duration.zero;

  void sync(DateTime? serverTime) {
    if (serverTime == null) return;
    _server = serverTime;
    _at = _ticks();
  }

  DateTime? get now => _server?.add(_ticks() - _at);

  /// [start]-аас хойш өнгөрсөн хугацаа. Хэзээ ч сөрөг биш.
  Duration since(DateTime? start) {
    final n = now;
    if (n == null || start == null || n.isBefore(start)) return Duration.zero;
    return n.difference(start);
  }
}

extension on Stopwatch {
  Duration elapsedNow() => elapsed;
}
