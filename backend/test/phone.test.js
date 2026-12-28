// Бөх утасны дугаараа солих: шинэ дугаар нь өөрийнх нь гэдгийг кодоор баталсны дараа л хүсэлт болно.
// Буруу бичсэн дугаарын эзэн нууц үг сэргээж бөхийн эрхийг авч болохгүй.
const { test, before, after, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');

const { db, api } = h;
const PASSWORD = 'password-1';
let staff;
before(async () => {
  await h.setup();
  const a = await h.adminRow('staff');
  staff = (await api('POST', '/api/admin/login', { body: { username: a.username, password: 'test-password-1' } })).body.token;
});
after(h.teardown);
afterEach(h.realTime);

const auth = (path, body, ip) => api('POST', `/api/app/auth/${path}`, { body, ip });
async function person() {
  const phone = h.nextPhone();
  await auth('register/code', { phone });
  const { token, user } = (await auth('register', { name: 'Бөх', phone, password: PASSWORD, code: '1234' })).body;
  const w = await h.wrestler({ userId: user.id, weight: 118 });
  const call = (method, path, body, ip) => api(method, `/api/app/bukh/${path}`, { token, body, ip });
  return {
    phone, token, user, w,
    code: (to, password = PASSWORD) => call('POST', 'phone-code', { phone: to, password }),
    send: (to, extra = {}) => call('POST', 'profile-changes', { changes: [{ field: 'phone', value: to }], password: PASSWORD, code: '1234', ...extra }),
    call,
    phoneNow: async () => (await db.User.findByPk(user.id)).phone,
    pending: () => db.ProfileChange.count({ where: { wrestlerId: w.id, status: 'pending' } }),
  };
}
const bothOf = (to) => [{ field: 'weight', value: 121 }, { field: 'phone', value: to }];
const decide = (id, what = 'approve', body = {}) => api('POST', `/api/admin/requests/profiles/${id}/${what}`, { token: staff, body });
const listed = async (id) => (await api('GET', '/api/admin/requests/profiles?limit=100', { token: staff })).body.items.find((r) => r.id === id);

test('зөв код, нууц үг: баталгаажсан хүсэлт, зөвшөөрсний дараа шинэ дугаараар нэвтэрнэ', async () => {
  const me = await person();
  const to = h.nextPhone();
  const sent = await me.code(to);
  assert.deepEqual([sent.status, JSON.stringify(sent.body).includes('1234')], [200, false]);
  const r = await me.send(to);
  assert.equal(r.status, 201);
  const id = r.body[0].id;
  assert.equal((await listed(id)).verified, true);
  assert.equal(await me.phoneNow(), me.phone);
  let profile = (await me.call('GET', 'profile')).body;
  assert.deepEqual([profile.hasPassword, profile.phoneChangedAt], [true, null]);
  assert.equal((await decide(id)).status, 200);
  assert.equal(await me.phoneNow(), to);
  assert.equal((await auth('login', { phone: to, password: PASSWORD })).status, 200);
  assert.equal((await auth('login', { phone: me.phone, password: PASSWORD })).status, 401);
  profile = (await me.call('GET', 'profile')).body;
  assert.ok(profile.phoneChangedAt);
  h.at(new Date(Date.now() + 31 * 24 * 3600e3).toISOString());
  assert.equal((await me.call('GET', 'profile')).body.phoneChangedAt, null);
});

test('код аваагүй, бүртгүүлэх, сэргээх, өөр дугаарын код: хүсэлт үүсэхгүй', async () => {
  const me = await person();
  const to = h.nextPhone();
  // Код аваагүй
  assert.equal((await me.send(to)).status, 400);
  // Бүртгүүлэх, сэргээх код
  await auth('register/code', { phone: to });
  assert.equal((await me.send(to)).status, 400);
  await auth('reset/code', { phone: me.phone });
  assert.equal((await me.send(me.phone)).status, 400);
  // Өөр дугаарын код
  await me.code(h.nextPhone());
  assert.equal((await me.send(to)).status, 400);
  assert.equal(await me.pending(), 0);
});

test('кодгүй, буруу код: дангаар ч, changes дотор ч хүсэлт үүсэхгүй', async () => {
  const me = await person();
  const to = h.nextPhone();
  // Код нь ирсэн ч бичээгүй, буруу бичсэн: дангаар, changes дотор, бусад талбартай хамт
  await me.code(to);
  for (const code of [undefined, '', '9999', null, 1111]) assert.equal((await me.send(to, { code })).status, 400, String(code));
  assert.equal((await me.call('POST', 'profile-changes', { field: 'phone', value: to })).status, 400);
  assert.equal((await me.call('POST', 'profile-changes', { field: 'phone', value: to, password: PASSWORD })).status, 400);
  const both = bothOf(to);
  assert.equal((await me.call('POST', 'profile-changes', { changes: both })).status, 400);
  assert.equal((await me.call('POST', 'profile-changes', { changes: both, phone: h.nextPhone(), code: '9999', password: PASSWORD })).status, 400);
  assert.equal(await me.pending(), 0);
});

test('хугацаа дууссан, хэрэглэсэн код хүчингүй; утас солих кодоор бүртгүүлж болохгүй', async () => {
  const me = await person();
  const to = h.nextPhone();
  // 5 минутын дараа
  await me.code(to);
  h.at(new Date(Date.now() + 5 * 60e3 + 1000).toISOString());
  assert.equal((await me.send(to)).status, 400);
  h.realTime();
  // Нэг код нэг удаа
  await me.code(to);
  const ok = await me.call('POST', 'profile-changes', { changes: bothOf(to), code: '1234', password: PASSWORD });
  assert.deepEqual([ok.status, ok.body.length], [201, 2]);
  await me.call('DELETE', `profile-changes/${ok.body[1].id}`);
  assert.equal((await me.send(to)).status, 400);
  // Дугаар солих кодоор бүртгүүлж болохгүй
  const other = h.nextPhone();
  await me.code(other);
  assert.equal((await auth('register', { name: 'Х', phone: other, password: PASSWORD, code: '1234' })).status, 400);
});

test('5 буруу оролдлогын дараа зөв код ч хүчингүй; дугаарт цагт 5 код, олон IP-ээс ч', async () => {
  const me = await person();
  const to = h.nextPhone();
  await me.code(to);
  for (let i = 0; i < 5; i++) assert.equal((await me.send(to, { code: '0000' })).status, 400);
  assert.equal((await me.send(to)).status, 400);
  const more = [];
  for (let i = 0; i < 5; i++) more.push((await me.code(to)).status);
  assert.deepEqual(more, [200, 200, 200, 200, 429]);
  // Буруу оролдлогыг дугаараар тоолно, body.phone-оор хуурч болохгүй
  const tries = [];
  for (let i = 0; i < 6; i++) tries.push((await me.send(to, { code: '0000', phone: h.nextPhone() })).status);
  assert.equal(tries.at(-1), 429);
});

test('нууц үг: буруу, дутуу бол код илгээхгүй, хүсэлт үүсэхгүй; нууц үггүй (Google) бол асуухгүй', async () => {
  const me = await person();
  const to = h.nextPhone();
  for (const password of ['буруу-нууц', undefined]) assert.equal((await me.call('POST', 'phone-code', { phone: to, password })).status, 400);
  assert.equal(await db.SmsCode.count({ where: { phone: to } }), 0);
  await me.code(to);
  for (const password of ['буруу-нууц', undefined]) assert.equal((await me.send(to, { password })).status, 400);
  assert.equal(await me.pending(), 0);
  await db.User.update({ passwordHash: null }, { where: { id: me.user.id }, hooks: false });
  assert.equal((await me.call('GET', 'profile')).body.hasPassword, false);
  assert.equal((await me.send(to, { password: undefined })).status, 201);
});

test('бүртгэлтэй, одоогийн дугаар руу код илгээхгүй; код авснаас хойш бүртгүүлсэн бол хүсэлт 409', async () => {
  const me = await person();
  const other = await person();
  assert.equal((await me.code(other.phone)).status, 409);
  assert.equal((await me.code(me.phone)).status, 400);
  assert.equal(await db.SmsCode.count({ where: { purpose: 'phone', phone: [other.phone, me.phone] } }), 0);
  const to = h.nextPhone();
  await me.code(to);
  await auth('register/code', { phone: to });
  assert.equal((await auth('register', { name: 'Эзэн', phone: to, password: PASSWORD, code: '1234' })).status, 201);
  assert.equal((await me.send(to)).status, 409);
  assert.equal(await me.pending(), 0);
});

test('зөвшөөрөхөөс өмнө дугаар нь өөр хүнд бүртгэгдсэн: 409, хэн нь ч өөрчлөгдөхгүй', async () => {
  const me = await person();
  const to = h.nextPhone();
  await me.code(to);
  const { id } = (await me.send(to)).body[0];
  await auth('register/code', { phone: to });
  assert.equal((await auth('register', { name: 'Эзэн', phone: to, password: 'password-2', code: '1234' })).status, 201);
  const r = await decide(id);
  assert.deepEqual([r.status, r.body.message], [409, 'Энэ утасны дугаар бүртгэлтэй байна.']);
  assert.equal(await me.phoneNow(), me.phone);
  assert.equal(await me.pending(), 1);
});

test('буруу бичсэн дугаар: танихгүй хүн нууц үг сэргээж бөхийн эрхийг авч чадахгүй', async () => {
  const me = await person();
  const stranger = h.nextPhone();
  // Код нь танихгүй хүний утсанд очсон: бөх мэдэхгүй
  await me.code(stranger);
  assert.equal((await me.send(stranger, { code: '' })).status, 400);
  // Код шалгадаггүй байсан үеийн хүсэлт
  const old = await db.ProfileChange.create({ wrestlerId: me.w.id, field: 'phone', oldValue: me.phone, newValue: stranger });
  assert.equal((await listed(old.id)).verified, false);
  const r = await decide(old.id);
  assert.equal(r.status, 409);
  assert.match(r.body.message, /кодоор баталгаажуулаагүй/);
  await auth('reset/code', { phone: stranger });
  assert.equal((await auth('reset', { phone: stranger, password: 'stranger-1', code: '1234' })).status, 400);
  assert.equal((await auth('login', { phone: stranger, password: 'stranger-1' })).status, 401);
  assert.equal(await me.phoneNow(), me.phone);
  // Татгалзаж болно, дараа нь бөх кодтойгоор дахин илгээнэ
  assert.equal((await decide(old.id, 'reject', { reason: 'Кодгүй' })).status, 200);
  const to = h.nextPhone();
  await me.code(to);
  assert.equal((await me.send(to)).status, 201);
});

test('баталгаажуулсан хүн нь бөхөөс салсан бол дугаар нь дараагийн эзэнд очихгүй', async () => {
  const me = await person();
  const next = await person();
  const to = h.nextPhone();
  await me.code(to);
  const { id } = (await me.send(to)).body[0];
  await next.w.update({ userId: null });
  await me.w.update({ userId: next.user.id });
  assert.equal((await listed(id)).verified, false);
  const r = await decide(id);
  assert.equal(r.status, 409);
  assert.equal(await next.phoneNow(), next.phone);
});
