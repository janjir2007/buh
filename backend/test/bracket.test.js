const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');
const bracket = require('../src/services/bracket');

const { Match, PointEntry, AuditLog, Tournament } = h.db;
before(h.setup);
after(h.teardown);

const current = async (t) => {
  await t.reload();
  return Match.findAll({ where: { tournamentId: t.id, round: t.currentRound }, order: [['position', 'ASC']] });
};
// Давааг улаан талаар нь дуусгана
async function playRound(t) {
  const rows = await current(t);
  if (t.confirmedRound < t.currentRound) await bracket.confirmRound(t.id);
  for (const m of rows) if (m.status !== 'done') await bracket.setResult(m.id, m.redId);
}
const settled = async (list) => (await Promise.allSettled(list)).map((r) => (r.status === 'fulfilled' ? 'ok' : r.reason.status));

test('8 бөх: 3 даваа, түрүү бөх, оноо нэг л удаа', async () => {
  const { t } = await h.tournament({ n: 8 });
  await h.begin(t.id, { seed: 1 });
  for (const [round, matches] of [[1, 4], [2, 2], [3, 1]]) {
    assert.equal((await current(t)).length, matches);
    assert.equal(t.currentRound, round);
    await assert.rejects(bracket.finish(t.id), { status: 409 });
    await playRound(t);
  }
  const [final] = await current(t);
  assert.deepEqual(await settled([bracket.finish(t.id), bracket.finish(t.id)]).then((r) => r.sort()), [409, 'ok']);
  await t.reload();
  assert.equal(t.championId, final.winnerId);
  const entries = await PointEntry.findAll({ where: { tournamentId: t.id } });
  assert.deepEqual(entries.map((e) => e.points).sort((a, b) => a - b), [100, 100, 150, 250]);
  await assert.rejects(bracket.undoResult(final.id), { status: 409 });
});

test('5 бөх: 3 нь чөлөөтэй давж, 2-р даваанд 4 бөх', async () => {
  const { t } = await h.tournament({ n: 5 });
  await h.begin(t.id, { seed: 2 });
  const first = await current(t);
  assert.equal(first.filter((m) => m.bye && m.status === 'done' && m.winnerId === m.redId).length, 3);
  const real = first.find((m) => !m.bye);
  // Чөлөөтэй бөхтэй солих: winner нь шинэ бөх болно
  await bracket.unconfirmRound(t.id);
  const bye = first.find((m) => m.bye);
  await bracket.swap(t.id, real.redId, bye.redId);
  await bye.reload();
  assert.equal(bye.winnerId, real.redId);
  await bracket.confirmRound(t.id);
  await bracket.setResult(real.id, real.blueId);
  const second = await current(t);
  assert.equal(second.length, 2);
  assert.ok(second.every((m) => !m.bye && m.status === 'pending'));
  assert.ok(second.flatMap((m) => [m.redId, m.blueId]).includes(real.redId));
});

test('хоёр ажилтан зэрэг: нэг дүн орж, нөгөөд нь 409', async () => {
  const { t } = await h.tournament({ n: 4 });
  await h.begin(t.id);
  const [m] = await current(t);
  const r = await settled([bracket.setResult(m.id, m.redId), bracket.setResult(m.id, m.blueId)]);
  assert.deepEqual(r.sort(), [409, 'ok']);
  assert.equal(await AuditLog.count({ where: { action: 'result', entityId: m.id } }), 1);
});

test('давааны сүүлийн хоёр дүн зэрэг орвол дараагийн даваа нэг л удаа үүснэ', async () => {
  const { t } = await h.tournament({ n: 4 });
  await h.begin(t.id);
  const [a, b] = await current(t);
  assert.deepEqual(await settled([bracket.setResult(a.id, a.redId), bracket.setResult(b.id, b.redId)]), ['ok', 'ok']);
  assert.equal((await current(t)).length, 1);
  assert.equal(t.currentRound, 2);
});

test('ялагч заавал хоёр бөхийн нэг', async () => {
  const { t, list } = await h.tournament({ n: 4 });
  await h.begin(t.id);
  const [m] = await current(t);
  const stranger = list.find((w) => ![m.redId, m.blueId].includes(w.id));
  await assert.rejects(bracket.setResult(m.id, stranger.id), { status: 400 });
  await assert.rejects(bracket.setResult(m.id, null), { status: 400 });
  // DB өөрөө ч зөвшөөрөхгүй
  await assert.rejects(m.update({ status: 'done', winnerId: stranger.id }), /matches_winner_ck/);
});

test('буцаах: зөвхөн сүүлийнх, дараагийн даваа эхлээгүй бол оноолтыг арилгана', async () => {
  const { t } = await h.tournament({ n: 4 });
  await h.begin(t.id);
  const [a, b] = await current(t);
  await bracket.setResult(a.id, a.redId);
  await bracket.setResult(b.id, b.redId);
  await assert.rejects(bracket.undoResult(a.id), { status: 409 });
  // Зэрэг дарахад нэг л дүн буцна
  assert.deepEqual((await settled([bracket.undoResult(b.id), bracket.undoResult(b.id)])).sort(), [409, 'ok']);
  await b.reload();
  assert.equal(b.status, 'live');
  assert.equal(b.winnerId, null);
  await t.reload();
  assert.equal(t.currentRound, 1);
  assert.equal(await Match.count({ where: { tournamentId: t.id, round: 2 } }), 0);

  await bracket.setResult(b.id, b.blueId);
  const [final] = await current(t);
  assert.ok([final.redId, final.blueId].includes(b.blueId));
  await bracket.confirmRound(t.id);
  await bracket.startMatch(final.id);
  await assert.rejects(bracket.undoResult(b.id), { status: 409 });
  assert.equal(await AuditLog.count({ where: { action: 'undo', entityId: b.id } }), 1);
});

test('олон дэвжээ: хэд хэдэн барилдаан зэрэг live, нэгийг хоёр эхлүүлэхгүй', async () => {
  const { t } = await h.tournament({ n: 8 });
  await assert.rejects(bracket.swap(t.id, 1, 2), { status: 409 });
  await h.begin(t.id);
  const [a, b] = await current(t);
  await bracket.startMatch(a.id);
  await bracket.startMatch(b.id);
  await assert.rejects(bracket.startMatch(a.id), { status: 409 });
  await assert.rejects(bracket.swap(t.id, a.redId, b.redId), { status: 409 });
});

test('эхлүүлэх нөхцөл: хаасан бүртгэл, 2-оос доошгүй бөх, нэг л удаа', async () => {
  const open = await h.tournament({ n: 4, status: 'registration' });
  await assert.rejects(h.begin(open.t.id), { status: 409 });
  const one = await h.tournament({ n: 1 });
  await assert.rejects(h.begin(one.t.id), { status: 409 });
  assert.equal((await Tournament.findByPk(one.t.id)).status, 'closed');
  const two = await h.tournament({ n: 2 });
  // Оноолтыг хараагүй байж эхлүүлэхгүй
  await assert.rejects(bracket.start(two.t.id), { status: 409 });
  await bracket.draw(two.t.id);
  assert.deepEqual((await settled([h.begin(two.t.id), h.begin(two.t.id)])).sort(), [409, 'ok']);
  assert.equal(await Match.count({ where: { tournamentId: two.t.id } }), 1);
});

test('"Ирлээ": зөвхөн өөрийн тал, хос солигдоход арилна', async () => {
  const { t } = await h.tournament({ n: 4 });
  await h.begin(t.id);
  const [a, b] = await current(t);
  await bracket.setReady(a.blueId, a.id, true);
  await a.reload();
  assert.ok(a.blueReadyAt);
  assert.equal(a.redReadyAt, null);
  await bracket.unconfirmRound(t.id);
  await bracket.swap(t.id, a.redId, b.redId);
  await bracket.confirmRound(t.id);
  await a.reload();
  assert.equal(a.blueReadyAt, null);
  await bracket.setReady(a.redId, a.id, true);
  await bracket.setReady(a.redId, a.id, false);
  await a.reload();
  assert.equal(a.redReadyAt, null);
  await bracket.setResult(a.id, a.redId);
  await assert.rejects(bracket.setReady(a.blueId, a.id, true), { status: 409 });
});

test('дараагийн давааны оноолт батлагдах хүртэл: дүн, эхлүүлэх, "Ирлээ" 409; солиод батална', async () => {
  const { t } = await h.tournament({ n: 8 });
  await h.begin(t.id);
  await playRound(t);
  const [a, b] = await current(t);
  assert.deepEqual([t.currentRound, t.confirmedRound], [2, 1]);
  await assert.rejects(bracket.startMatch(a.id), { status: 409 });
  await assert.rejects(bracket.setResult(a.id, a.redId), { status: 409 });
  await assert.rejects(bracket.setReady(a.redId, a.id, true), { status: 409 });
  await bracket.swap(t.id, a.redId, b.redId);

  // Ажилтны харснаас өөрчлөгдсөн оноолтыг батлахгүй
  const seen = bracket.drawKey(await current(t));
  await bracket.swap(t.id, a.blueId, b.blueId);
  await assert.rejects(bracket.confirmRound(t.id, { round: 2, drawKey: seen }), { status: 409 });
  await assert.rejects(bracket.confirmRound(t.id, { round: 1 }), { status: 409 });
  const drawKey = bracket.drawKey(await current(t));
  assert.deepEqual((await settled([bracket.confirmRound(t.id, { round: 2, drawKey }), bracket.confirmRound(t.id, { round: 2, drawKey })])).sort(), [409, 'ok']);

  // Баталсны дараа шууд солихгүй: эхлээд буцааж нууна
  await assert.rejects(bracket.swap(t.id, a.blueId, b.blueId), { status: 409 });
  await bracket.unconfirmRound(t.id);
  await assert.rejects(bracket.unconfirmRound(t.id), { status: 409 });
  await bracket.swap(t.id, a.blueId, b.blueId);
  await bracket.confirmRound(t.id);
  await bracket.startMatch(a.id);
  await assert.rejects(bracket.unconfirmRound(t.id), { status: 409 });
  assert.equal(await AuditLog.count({ where: { entityId: t.id, action: ['confirm_round', 'unconfirm_round'] } }), 3);
});

test('баталсан ч эхлээгүй даваа: өмнөх дүнг буцааж болно', async () => {
  const { t } = await h.tournament({ n: 4 });
  await h.begin(t.id);
  await playRound(t);
  await bracket.confirmRound(t.id);
  const last = await Match.findOne({ where: { tournamentId: t.id }, order: [['resultNo', 'DESC NULLS LAST']] });
  await bracket.undoResult(last.id);
  await t.reload();
  assert.deepEqual([t.currentRound, t.confirmedRound], [1, 1]);
  await last.reload();
  assert.equal(last.undoNo, 1);
  await bracket.setResult(last.id, last.redId);
  await t.reload();
  assert.deepEqual([t.currentRound, t.confirmedRound], [2, 1]);
});

test('дүнг харсан хостой нь тулгана: солигдсон, буцаагдсан бол 409', async () => {
  const { t } = await h.tournament({ n: 4 });
  await h.begin(t.id);
  const [m] = await current(t);
  const seen = { redId: m.redId, blueId: m.blueId, undoNo: 0 };
  await assert.rejects(bracket.setResult(m.id, m.redId, { seen: { ...seen, blueId: 999 } }), { status: 409 });
  await bracket.setResult(m.id, m.blueId, { seen });
  await bracket.undoResult(m.id);
  await assert.rejects(bracket.setResult(m.id, m.redId, { seen }), { status: 409 });
  await bracket.setResult(m.id, m.redId, { seen: { ...seen, undoNo: 1 } });
});
