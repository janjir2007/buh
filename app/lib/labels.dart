/// Харагдах текстийн туслахууд. Огноо "YYYY-MM-DD": цагийн бүсээр хэзээ ч хөрвүүлэхгүй.
const _weekdays = ['Даваа', 'Мягмар', 'Лхагва', 'Пүрэв', 'Баасан', 'Бямба', 'Ням'];

/// "2027-01-09" → "1-р сарын 9"
String shortDate(String ymd) {
  final d = _parse(ymd);
  return d == null ? '' : '${d.month}-р сарын ${d.day}';
}

/// "2027-01-09" → "1-р сарын 9, Бямба"
String dateWithDay(String ymd) {
  final d = _parse(ymd);
  return d == null ? '' : '${shortDate(ymd)}, ${_weekdays[d.weekday - 1]}';
}

DateTime? _parse(String ymd) => DateTime.tryParse('${ymd}T00:00:00Z');

/// Барилдааны цаг: 8:26, нэг цагаас хойш 1:02:05
String clockText(Duration d) {
  final s = (d.inSeconds % 60).toString().padLeft(2, '0');
  if (d.inHours == 0) return '${d.inMinutes}:$s';
  return '${d.inHours}:${(d.inMinutes % 60).toString().padLeft(2, '0')}:$s';
}
