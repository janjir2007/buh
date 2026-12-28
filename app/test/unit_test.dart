import 'package:buh_app/api.dart';
import 'package:buh_app/clock.dart';
import 'package:buh_app/config.dart';
import 'package:buh_app/labels.dart';
import 'package:buh_app/models.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_test/flutter_test.dart';

import 'helpers.dart' as h;

void main() {
  test('барилдааны цаг серверийн цагаас тоологдоно, хэзээ ч сөрөг биш', () {
    var ticks = Duration.zero;
    final clock = ServerClock(ticks: () => ticks);
    final start = DateTime.utc(2026, 12, 28, 4);
    expect(clock.since(start), Duration.zero, reason: 'серверээс хариу ирээгүй');
    clock.sync(DateTime.utc(2026, 12, 28, 4, 8, 24));
    expect(clockText(clock.since(start)), '8:24');
    ticks += const Duration(seconds: 2);
    expect(clockText(clock.since(start)), '8:26');
    // Эхэлсэн цаг нь серверийнхээс хойш (жижиг зөрүү) байсан ч
    expect(clock.since(DateTime.utc(2026, 12, 28, 5)), Duration.zero);
    expect(clock.since(null), Duration.zero);
    // Дараагийн хариу засна
    clock.sync(DateTime.utc(2026, 12, 28, 4, 10));
    expect(clockText(clock.since(start)), '10:00');
    clock.sync(null);
    expect(clockText(clock.since(start)), '10:00');
  });

  test('огноо, цагийн бичиглэл', () {
    expect(shortDate('2027-01-09'), '1-р сарын 9');
    expect(dateWithDay('2027-01-09'), '1-р сарын 9, Бямба');
    expect(shortDate(''), '');
    expect(clockText(const Duration(seconds: 5)), '0:05');
    expect(clockText(const Duration(hours: 1, minutes: 2, seconds: 5)), '1:02:05');
  });

  test('API хаяг', () {
    expect(resolveApiUrl(defined: 'https://x.mn/', release: true), 'https://x.mn');
    expect(resolveApiUrl(defined: '', release: true), null);
    expect(resolveApiUrl(defined: '', release: false, web: false, platform: TargetPlatform.android), 'http://10.0.2.2:4400');
    expect(resolveApiUrl(defined: '', release: false, web: true, platform: TargetPlatform.android), 'http://localhost:4400');
  });

  test('зөвхөн нийтийн зургийг ачаална', () {
    final api = ApiClient(baseUrl: 'http://x');
    expect(api.photoUrl('/uploads/a.jpg'), 'http://x/uploads/a.jpg');
    expect(api.photoUrl('http://evil/a.jpg'), null);
    expect(api.photoUrl(null), null);
  });

  test('дутуу, буруу хариунд унахгүй', () {
    final d = HomeData(const {});
    expect([d.live, d.upcoming, d.top, d.lastChampion], [null, <Object>[], <Object>[], null]);
    final m = MatchInfo(h.result);
    expect([m.winner.name, m.loser!.name], ['Д.Тэнгисболд', 'Т.Чулуунхүү']);
  });
}
