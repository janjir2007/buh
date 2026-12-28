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

/// "2027-01-09" → "2027 оны 1-р сарын 9"
String fullDate(String ymd) {
  final d = _parse(ymd);
  return d == null ? '' : '${d.year} оны ${shortDate(ymd)}';
}

/// "2026-11-14" → "11/14"
String monthDay(String ymd) => _parse(ymd) == null ? '' : ymd.substring(5).replaceFirst('-', '/');

/// Улаанбаатарын өдөр (UTC+8, зуны цаггүй): утасны цагийн бүсээс хамаарахгүй
String ubDay(DateTime utc) => utc.toUtc().add(const Duration(hours: 8)).toIso8601String().substring(0, 10);

DateTime? _parse(String ymd) => DateTime.tryParse('${ymd}T00:00:00Z');

/// Монгол цагаан толгойн дарааллаар
const aimags = [
  'Архангай', 'Баян-Өлгий', 'Баянхонгор', 'Булган', 'Говь-Алтай', 'Говьсүмбэр', 'Дархан-Уул', 'Дорноговь', 'Дорнод', 'Дундговь', 'Завхан', //
  'Орхон', 'Өвөрхангай', 'Өмнөговь', 'Сүхбаатар', 'Сэлэнгэ', 'Төв', 'Увс', 'Улаанбаатар', 'Ховд', 'Хөвсгөл', 'Хэнтий', //
];

/// Барилдааны цаг: 8:26, нэг цагаас хойш 1:02:05
String clockText(Duration d) {
  final s = (d.inSeconds % 60).toString().padLeft(2, '0');
  if (d.inHours == 0) return '${d.inMinutes}:$s';
  return '${d.inHours}:${(d.inMinutes % 60).toString().padLeft(2, '0')}:$s';
}
