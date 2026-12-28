const { test, before, after, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');
const points = require('../src/services/points');
const bracket = require('../src/services/bracket');
const { getRanking, rankOf } = require('../src/services/ranking');
const { seasonRecord } = require('../src/services/records');

const { Match, PointEntry, SeasonRecord } = h.db;
before(h.setup);
after(h.teardown);
afterEach(h.realTime);

test('онооны 4 дүрэм totalByRoundsWon-той яг таарна', () => {
  for (const rule of h.demo.pointRules) {
    for (const [rounds, sum] of Object.entries(rule.totalByRoundsWon)) assert.equal(points.total(rule, Number(rounds)), sum, `${rule.name} ${rounds}`);
    assert.equal(points.total(rule, 0), 0);
    if (rule.firstPaidRound > 1) assert.equal(points.total(rule, rule.firstPaidRound - 1), 0);
  }
  // 8 хүртэлх хүснэгттэй дүрэм, 10 даваатай тэмцээн
  assert.equal(points.total(h.demo.pointRules[2], 10), 790);
});

test('чөлөөтэй давсныг тооцох эсэх нь тохиргоо', () => {
  const m = [{ redId: 1, blueId: null, winnerId: 1, bye: true }, { redId: 1, blueId: 2, winnerId: 1, bye: false }];
  assert.equal(points.roundsWon(m, true).get(1), 2);
  assert.equal(points.roundsWon(m, false).get(1), 1);
});

test('жил солигдох: 1-р сарын 1-нд өмнөх жил, шинэ оноо ормогц шинэ жил', async () => {
  const [a, b] = await h.wrestlers(2);
  const add = (w, date, n) => PointEntry.create({ wrestlerId: w.id, date, points: n, source: 'import' });
  await add(a, '2025-12-01', 900);
  await add(a, '2026-12-13', 100);
  await add(b, '2026-12-13', 200);

  h.at('2026-12-31T12:00:00Z');
  assert.equal((await getRanking()).year, 2026);
  // УБ-д 2027-01-01 00:30, UTC-ээр 2026 хэвээр
  h.at('2026-12-31T16:30:00Z');
  const r = await getRanking();
  assert.equal(r.year, 2026);
  assert.equal(r.currentYear, 2027);
  assert.deepEqual(r.items.map((x) => [x.rank, x.wrestler.id, x.total]), [[1, b.id, 200], [2, a.id, 100]]);
  assert.deepEqual(await rankOf(a.id), { year: 2026, rank: 2, total: 100 });

  // Тодорхой жил асуувал түүнийг л, хоосон ч бай
  assert.deepEqual((await getRanking({ year: 2027 })).items, []);
  assert.equal((await getRanking({ year: 2025 })).items[0].total, 900);

  await add(a, '2027-01-09', 50);
  assert.equal((await getRanking()).year, 2027);
  assert.deepEqual(await rankOf(b.id), { year: 2027, rank: null, total: 0 });
});

test('жилийн дүн: импорт + барилдсан, bye орохгүй, юу ч давхар тоологдохгүй', async () => {
  h.at('2026-12-28T04:00:00Z');
  const { t, list } = await h.tournament({ n: 3, date: '2026-12-28' });
  for (const w of list) await SeasonRecord.create({ wrestlerId: w.id, year: 2026, wins: 10, losses: 5 });
  await SeasonRecord.create({ wrestlerId: list[0].id, year: 2025, wins: 99, losses: 99 });
  // Мөн жилийн импорт оноо дүнд нөлөөлөхгүй
  await PointEntry.create({ wrestlerId: list[0].id, date: '2026-05-01', points: 100, source: 'import' });
  await h.begin(t.id, { seed: 3 });
  const round1 = await Match.findAll({ where: { tournamentId: t.id } });
  const bye = round1.find((m) => m.bye);
  const m = round1.find((x) => !x.bye);
  const loser = m.blueId;
  const record = async (id) => { const { wins, losses } = await seasonRecord(id); return [wins, losses]; };
  assert.deepEqual(await record(bye.redId), [10, 5]);

  await bracket.setResult(m.id, m.redId);
  assert.deepEqual(await record(m.redId), [11, 5]);
  assert.deepEqual(await record(loser), [10, 6]);
  // Буцааж, дахин оруулахад нэмэгдэхгүй
  await bracket.undoResult(m.id);
  assert.deepEqual(await record(m.redId), [10, 5]);
  await bracket.setResult(m.id, m.redId);
  const [final] = await Match.findAll({ where: { tournamentId: t.id, round: 2 } });
  await bracket.confirmRound(t.id);
  await bracket.setResult(final.id, bye.redId);
  const before = await record(bye.redId);
  assert.deepEqual(before, [11, 5]);
  // Дуусгаж оноо бичигдэхэд дүн өөрчлөгдөхгүй
  await bracket.finish(t.id);
  assert.deepEqual(await record(bye.redId), before);
  assert.deepEqual(await record(m.redId), [11, 6]);

  // 1-р сарын 1: өмнөх жилийн дүн, жилтэйгээ
  h.at('2026-12-31T16:00:00Z');
  assert.deepEqual(await seasonRecord(loser), { year: 2026, bouts: 16, wins: 10, losses: 6 });
  // Нэг эх сурвалжаас нэг жилд хоёр мөр орохгүй
  await assert.rejects(SeasonRecord.create({ wrestlerId: loser, year: 2026, wins: 1 }), { name: 'SequelizeUniqueConstraintError' });
  // Цуцлагдсан тэмцээн орохгүй
  await t.update({ status: 'cancelled' });
  assert.deepEqual(await record(loser), [10, 5]);
});

test('юу ч байхгүй бөх: энэ жил, 0-0', async () => {
  h.at('2027-01-01T04:00:00Z');
  assert.deepEqual(await seasonRecord((await h.wrestler()).id), { year: 2027, bouts: 0, wins: 0, losses: 0 });
});
