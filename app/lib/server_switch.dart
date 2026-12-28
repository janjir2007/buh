import 'api.dart';

/// Сервер баталсны дараа л солигддог товч ("Би танхимд ирлээ", "Бүртгүүлэх").
/// Хэзээ ч өөрөө дахин илгээхгүй. Хариу нь алдагдсан бол серверээс асууж байж л дүгнэнэ.
class ServerSwitch {
  ServerSwitch({required this.changed, required this.reload, required this.rejected});

  final void Function() changed;

  /// Энэ мөчөөс хойшхи өгөгдлийг ачаална
  final Future<void> Function() reload;

  /// Сервер татгалзсан (4xx)
  final void Function(ApiException) rejected;

  /// Илгээх бүрд нэмэгдэнэ. Түүнээс өмнө асуусан өгөгдөл ([asOf] < version) хуучин.
  int version = 0;

  int? _id;
  bool _wanted = false, _sending = false, _failed = false;
  int? _doneId;
  bool _done = false;

  /// [id] зүйлийн одоогийн төлөв. [server]: [asOf] хувилбарын үед асуусан хариу.
  bool isOn(int id, {required bool server, required int asOf}) => _doneId == id && asOf < version ? _done : server;

  bool sending(int id) => _sending && _id == id;

  /// Илгээж чадаагүй бол хэлэх үг. [on] нь [isOn].
  String? error(int id, {required bool on, required int asOf}) {
    if (!_failed || _id != id || on == _wanted) return null;
    return asOf < version ? 'Илгээгдсэн эсэх нь тодорхойгүй. Дахин дарна уу.' : 'Илгээгдсэнгүй. Дахин дарна уу.';
  }

  Future<void> send(int id, {required bool on, required Future<void> Function() request}) async {
    if (sending(id)) return;
    _id = id;
    _wanted = on;
    _sending = true;
    _failed = false;
    changed();
    // Энэ хооронд өөр барилдааны товч дарагдсан бол түүнд нь саад болохгүй
    bool mine() => _id == id && _wanted == on;
    try {
      await request();
      version++;
      _doneId = id;
      _done = on;
      if (mine()) _sending = false;
      changed();
      await reload();
    } on ApiException catch (e) {
      version++;
      final refused = e.status != null && e.status! < 500;
      if (mine() && !refused) _failed = true;
      if (refused) rejected(e);
      await reload();
      if (mine()) _sending = false;
      changed();
    }
  }
}
