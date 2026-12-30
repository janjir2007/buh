/// Харагдах текстийн туслахууд. Огноо "YYYY-MM-DD": цагийн бүсээр хэзээ ч хөрвүүлэхгүй.
const _weekdays = ['Даваа', 'Мягмар', 'Лхагва', 'Пүрэв', 'Баасан', 'Бямба', 'Ням'];

/// Алтан цом: баг хожсон ч барилдаан үлдсэн үед. Холбооны хариу хүртэл түр (docs/QUESTIONS.md, 15): зөвхөн энд солино.
String altanWonEarly(String team) => '$team хожлоо. Үлдсэн барилдаан үргэлжилнэ.';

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

/// "2027-01-09" → ("9", "1-р сар", "Бямба")
(String day, String month, String weekday) dateParts(String ymd) {
  final d = _parse(ymd);
  return d == null ? ('', '', '') : ('${d.day}', '${d.month}-р сар', _weekdays[d.weekday - 1]);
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

/// Нэрийн "-ийг/-ыг": Ундрахбилэгийг, Хасбаатарыг, Мөнгөнхүүг, Тулгыг
String accusative(String name) {
  final low = name.toLowerCase();
  if (low.isEmpty) return name;
  // Урт эгшиг, й-ээр төгссөн
  if (RegExp(r'(аа|ээ|ий|оо|өө|уу|үү|[аоуүэөяеё]й|[уүюыё])$').hasMatch(low)) return [name, 'г'].join();
  final base = RegExp(r'[аоэөияеь]$').hasMatch(low) ? name.substring(0, name.length - 1) : name;
  // Нийлмэл нэрэнд сүүлийн үгийн эгшиг шийднэ: эр бол -ыг. ж ч ш г к, и, ь-ийн дараа үргэлж -ийг.
  final vowels = RegExp('[аоуыяёюэөүе]').allMatches(low);
  final back = vowels.isNotEmpty && 'аоуыяёю'.contains(vowels.last[0]!);
  return [base, back && !RegExp(r'[жчшгкиь]$').hasMatch(low) ? 'ыг' : 'ийг'].join();
}

/// "88110000" → "8811 0000"
String phoneText(String phone) => phone.length == 8 ? '${phone.substring(0, 4)} ${phone.substring(4)}' : phone;

/// Ялалтын тооны өмнөх үг: бүгд өнөөдрийнх эсэхийг сервер хэлнэ (Улсын наадам хоёр өдөр)
String sinceText(bool onlyToday) => onlyToday ? 'Өнөөдөр' : 'Энэ тэмцээнд';

/// Мэдээлэл хэр хуучин: "Саяны", "3 минутын өмнөх", "2 цагийн өмнөх"
String agoText(Duration d) {
  if (d.inMinutes < 1) return 'Саяны';
  return d.inHours < 1 ? '${d.inMinutes} минутын өмнөх' : '${d.inHours} цагийн өмнөх';
}
