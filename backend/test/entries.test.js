// Ажилтан бөхийг тэмцээнд шууд нэмэх, хасах
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');
const bracket = require('../src/services/bracket');

const { api, db } = h;
const { Entry, AuditLog } = db;
let staff;
before(async () => {
  await h.setup();
  const a = await h.adminRow('staff');
  staff = (await api('POST', '/api/admin/login', { body: { username: a.username, password: 'test-password-1' } })).body.token;
});
after(h.teardown);

const open = async (fields = {}) => (await h.tournament({ status: 'registration', date: h.addDays(h.today(), 10), ...fields })).t;
const add = (t, ws, token = staff) => api('POST', `/api/admin/tournaments/${t.id}/entries`, { token, body: { wrestlerIds: ws.map((w) => w.id ?? w) } });
const withdraw = (t, w, reason = 'Гэмтсэн') => api('DELETE', `/api/admin/tournaments/${t.id}/entries/${w.id}`, { token: staff, body: { reason } });
const statuses = async (t) => (await Entry.findAll({ where: { tournamentId: t.id }, order: [['id', 'ASC']] })).map((e) => e.status);

async function withAccount() {
  const user = db.User.build({ name: 'Б', phone: h.nextPhone() });
  await user.setPassword('password-1');
  await user.save();
  const w = await h.wrestler({ userId: user.id });
  const { token } = (await api('POST', '/api/app/auth/login', { body: { phone: user.phone, password: 'password-1' } })).body;
  return { w, token };
}

test('аппгүй бөхчүүдийг олноор нь нэмэхэд шууд зөвшөөрөгдөж, оноолтод орно', async () => {
  // Бүртгэл бөхчүүдэд хараахан нээгдээгүй байсан ч ажилтан нэмж болно
  const t = await open({ registrationOpensAt: h.addDays(h.today(), 3) });
  const list = await h.wrestlers(3);
  const r = await add(t, [...list, list[0]]); // нэг бөх хоёр удаа сонгогдсон
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.equal(r.body.registered, 3);
  const rows = await Entry.findAll({ where: { tournamentId: t.id } });
  assert.ok(rows.length === 3 && rows.every((e) => e.status === 'approved' && e.decidedAt && e.decidedById));
  const [log] = await AuditLog.findAll({ where: { entity: 'tournament', entityId: t.id, action: 'entry_add' } });
  assert.deepEqual(log.data.wrestlerIds, list.map((w) => w.id));
  assert.equal(log.adminName, 'Тест staff');

  // closed төлөвт ч болно
  await t.update({ status: 'closed' });
  assert.equal((await add(t, [await h.wrestler()])).status, 201);
  assert.equal((await bracket.draw(t.id)).length, 2);
});

test('хүлээгдэж буй хүсэлттэй бол түүнийг нь батална, давхар үүсгэхгүй', async () => {
  const t = await open();
  const { w, token } = await withAccount();
  assert.equal((await api('POST', `/api/app/bukh/tournaments/${t.id}/entry`, { token })).status, 201);
  const [request] = await Entry.findAll({ where: { tournamentId: t.id } });
  assert.equal((await add(t, [w, await h.wrestler()])).status, 201);
  assert.equal((await request.reload()).status, 'approved');
  assert.equal(await Entry.count({ where: { tournamentId: t.id, wrestlerId: w.id } }), 1);
  assert.equal((await api('GET', '/api/app/bukh/tournaments', { token })).body.find((x) => x.id === t.id).entry.status, 'approved');
});

test('бүгд эсвэл юу ч биш: хэн, яагаад болоогүйг хэлнэ', async () => {
  const t = await open();
  const { w: waiting, token } = await withAccount();
  await api('POST', `/api/app/bukh/tournaments/${t.id}/entry`, { token });
  const [fresh, already] = await h.wrestlers(2);
  await add(t, [already]);
  const r = await add(t, [fresh, waiting, already]);
  assert.equal(r.status, 409);
  assert.deepEqual(r.body.errors.map((e) => [e.wrestlerId, e.name]), [[already.id, already.name]]);
  assert.match(r.body.errors[0].reason, /аль хэдийн/);
  assert.ok(r.body.message.includes(already.name));
  // Хүлээгдэж байсан хүсэлт ч хөдлөөгүй
  assert.deepEqual(await statuses(t), ['pending', 'approved']);

  const missing = await add(t, [fresh, 999999]);
  assert.equal(missing.status, 404);
  assert.equal(missing.body.errors[0].wrestlerId, 999999);
  assert.equal(await Entry.count({ where: { tournamentId: t.id } }), 2);
});

test('тоо дүүрэх: багтахгүй бөхийг нэрлэж, нэгийг ч нэмэхгүй', async () => {
  const t = await open({ size: 3 });
  const [a, b, c, d] = await h.wrestlers(4);
  await add(t, [a]);
  const r = await add(t, [b, c, d]);
  assert.equal(r.status, 409);
  assert.deepEqual(r.body.errors.map((e) => e.wrestlerId), [d.id]);
  assert.match(r.body.errors[0].reason, /дүүрсэн/);
  assert.deepEqual(await statuses(t), ['approved']);
  assert.equal((await add(t, [b, c])).status, 201);
  assert.equal((await add(t, [d])).status, 409);
});

test('хоёр ажилтан сүүлийн суудалд зэрэг нэмэхэд нэг нь 409', async () => {
  const t = await open({ size: 2 });
  const [a, b, c] = await h.wrestlers(3);
  await add(t, [a]);
  const r = await Promise.all([add(t, [b]), add(t, [c])]);
  assert.deepEqual(r.map((x) => x.status).sort(), [201, 409]);
  // Нэг бөхийг зэрэг нэмэх
  const t2 = await open();
  assert.deepEqual((await Promise.all([add(t2, [a]), add(t2, [a])])).map((x) => x.status).sort(), [201, 409]);
  assert.deepEqual(await statuses(t2), ['approved']);
});

test('оноолтын дараа, эхэлсэн, ноорог тэмцээнд нэмэх, хасах 409', async () => {
  const { t, list } = await h.tournament({ n: 2 });
  const w = await h.wrestler();
  await bracket.draw(t.id);
  assert.equal((await add(t, [w])).status, 409);
  assert.equal((await withdraw(t, list[0])).status, 409);
  await bracket.start(t.id);
  assert.equal((await add(t, [w])).status, 409);
  assert.equal((await withdraw(t, list[0])).status, 409);
  assert.deepEqual(await statuses(t), ['approved', 'approved']);
  assert.equal((await add(await open({ status: 'draft' }), [w])).status, 409);
});

test('хасах: бичлэг, шалтгаан үлдэж бөхөд харагдана; дараа нь дахин нэмж болно', async () => {
  const t = await open({ size: 2 });
  const { w, token } = await withAccount();
  const other = await h.wrestler();
  await add(t, [w, other]);
  assert.equal((await withdraw(t, w, '')).status, 400);
  const r = await withdraw(t, w, 'Эмчийн дүгнэлт');
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.registered, 1);
  assert.equal((await withdraw(t, w)).status, 404);
  const mine = async () => {
    const list = (await api('GET', '/api/app/bukh/tournaments', { token })).body;
    const { status, reason } = list.find((x) => x.id === t.id).entry;
    return [status, reason];
  };
  assert.deepEqual(await mine(), ['withdrawn', 'Эмчийн дүгнэлт']);
  const log = await AuditLog.findOne({ where: { action: 'entry_withdraw', entityId: t.id } });
  assert.deepEqual(log.data, { wrestlerId: w.id, reason: 'Эмчийн дүгнэлт' });
  const listed = await api('GET', `/api/admin/tournaments/${t.id}/entries?status=withdrawn`, { token: staff });
  assert.deepEqual(listed.body.items.map((e) => e.wrestler.id), [w.id]);

  // Суудал суларсан тул дахин орно, хуучин бичлэг хэвээр
  assert.equal((await add(t, [w])).status, 201);
  assert.deepEqual(await mine(), ['approved', '']);
  assert.deepEqual((await statuses(t)).sort(), ['approved', 'approved', 'withdrawn']);
  // Дахин хасаад, дахин нэмэх
  await withdraw(t, w);
  assert.equal((await add(t, [w])).status, 201);
  // Хасагдсан бөх оноолтод орохгүй
  await withdraw(t, w);
  await add(t, [await h.wrestler()]);
  await t.update({ status: 'closed' });
  const ids = (await bracket.draw(t.id)).flatMap((m) => [m.redId, m.blueId]);
  assert.ok(ids.length === 2 && !ids.includes(w.id));
});

test('хүлээгдэж буй хүсэлтийг хасахгүй (татгалзана); эрх, буруу оролт', async () => {
  const t = await open();
  const { w, token } = await withAccount();
  await api('POST', `/api/app/bukh/tournaments/${t.id}/entry`, { token });
  assert.equal((await withdraw(t, w)).status, 409);
  assert.equal((await add(t, [w], token)).status, 401);
  for (const wrestlerIds of [undefined, [], 'x', ['a'], [null], [1.5], [0], Array(1025).fill(1)]) {
    assert.equal((await api('POST', `/api/admin/tournaments/${t.id}/entries`, { token: staff, body: { wrestlerIds } })).status, 400, String(wrestlerIds));
  }
  assert.equal((await api('POST', '/api/admin/tournaments/999999/entries', { token: staff, body: { wrestlerIds: [w.id] } })).status, 404);
});
