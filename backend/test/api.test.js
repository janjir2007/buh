const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const h = require('./helpers');
const { Op } = require('sequelize');
const bracket = require('../src/services/bracket');

const { api, db, JPG } = h;
let owner;
let staff;
before(async () => {
  await h.setup();
  [owner, staff] = await Promise.all(['owner', 'staff'].map(async (role) => {
    const a = await h.adminRow(role);
    const r = await api('POST', '/api/admin/login', { body: { username: a.username, password: 'test-password-1' } });
    assert.ok(r.body.token && !JSON.stringify(r.body).includes('passwordHash'));
    return r.body.token;
  }));
});
after(h.teardown);

async function register(phone = h.nextPhone(), password = 'password-1') {
  const sent = await api('POST', '/api/app/auth/register/code', { body: { phone } });
  assert.equal(sent.status, 200);
  assert.ok(!JSON.stringify(sent.body).includes('1234'));
  const r = await api('POST', '/api/app/auth/register', { body: { name: 'Тэмүүлэн', phone, password, code: '1234' } });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  return { ...r.body, phone };
}
async function linked(fields = {}) {
  const u = await register();
  const w = await h.wrestler({ userId: u.user.id, weight: 118, ...fields });
  return { ...u, w };
}

test('бүртгүүлэх: код, нууц үгийн урт, давхар утас', async () => {
  const phone = h.nextPhone();
  const body = { name: 'А', phone, password: 'password-1', code: '1234' };
  assert.equal((await api('POST', '/api/app/auth/register', { body })).status, 400); // код аваагүй
  await api('POST', '/api/app/auth/register/code', { body: { phone } });
  assert.equal((await api('POST', '/api/app/auth/register', { body: { ...body, code: '0000' } })).status, 400);
  assert.equal((await api('POST', '/api/app/auth/register', { body: { ...body, password: '1234567' } })).status, 400);
  assert.equal((await api('POST', '/api/app/auth/register', { body: { ...body, password: 'x'.repeat(73) } })).status, 400);
  assert.equal((await api('POST', '/api/app/auth/register', { body })).status, 201);
  assert.equal((await api('POST', '/api/app/auth/register/code', { body: { phone } })).status, 409);
});

test('кодыг 5 удаа буруу оруулбал зөв код ч хүчингүй, хугацаа 5 минут', async () => {
  const phone = h.nextPhone();
  const body = { name: 'А', phone, password: 'password-1', code: '1234' };
  await api('POST', '/api/app/auth/register/code', { body: { phone } });
  for (let i = 0; i < 5; i++) await api('POST', '/api/app/auth/register', { body: { ...body, code: '9999' } });
  assert.equal((await api('POST', '/api/app/auth/register', { body })).status, 400);
  await api('POST', '/api/app/auth/register/code', { body: { phone } });
  h.at(new Date(Date.now() + 6 * 60000));
  assert.equal((await api('POST', '/api/app/auth/register', { body })).status, 400);
  h.realTime();
});

test('нэвтрэх, нууц үг сэргээхэд хуучин token хүчингүй, бүртгэлгүй дугаарыг илчлэхгүй', async () => {
  const u = await register();
  assert.equal((await api('POST', '/api/app/auth/login', { body: { phone: u.phone, password: 'буруу-нууц' } })).status, 401);
  const known = await api('POST', '/api/app/auth/reset/code', { body: { phone: u.phone } });
  const unknown = await api('POST', '/api/app/auth/reset/code', { body: { phone: h.nextPhone() } });
  assert.deepEqual([known.status, known.body], [unknown.status, unknown.body]);
  const r = await api('POST', '/api/app/auth/reset', { body: { phone: u.phone, password: 'password-2', code: '1234' } });
  assert.equal(r.status, 200);
  assert.equal((await api('GET', '/api/app/me', { token: u.token })).status, 401);
  assert.equal((await api('GET', '/api/app/me', { token: r.body.token })).status, 200);
  assert.equal((await api('POST', '/api/app/auth/login', { body: { phone: u.phone, password: 'password-2' } })).status, 200);
});

test('rate limit: нэвтрэх, код илгээх', async () => {
  const phone = h.nextPhone();
  const ip = '10.9.9.9';
  const codes = [];
  for (let i = 0; i < 11; i++) codes.push((await api('POST', '/api/app/auth/login', { ip, body: { phone, password: 'x' } })).status);
  assert.deepEqual([codes[9], codes[10]], [401, 429]);
  const sends = [];
  for (let i = 0; i < 6; i++) sends.push((await api('POST', '/api/app/auth/register/code', { body: { phone } })).status);
  assert.deepEqual([sends[4], sends[5]], [200, 429]);
});

test('google, facebook mock: дахин ороход ижил хэрэглэгч', async () => {
  const go = (p, token) => api('POST', `/api/app/auth/${p}`, { body: { token } });
  const [a, b] = await Promise.all([go('google', 'mock:1:Болд'), go('google', 'mock:1:Болд')]);
  assert.equal(a.body.user.id, b.body.user.id);
  assert.notEqual((await go('facebook', 'mock:1:Болд')).body.user.id, a.body.user.id);
  assert.equal((await go('google', 'жинхэнэ')).status, 401);
  // Нууц үггүй хэрэглэгч нууц үггүйгээр акаунтаа устгана
  assert.equal((await api('DELETE', '/api/app/me', { token: a.body.token })).status, 200);
});

test('token төрөл: хэрэглэгч админд, админ апп-д орохгүй; бөх биш хүн /bukh-д орохгүй', async () => {
  const u = await register();
  assert.equal((await api('GET', '/api/admin/tournaments', { token: u.token })).status, 401);
  assert.equal((await api('GET', '/api/app/me', { token: owner })).status, 401);
  assert.equal((await api('GET', '/api/app/bukh/home', { token: u.token })).status, 403);
  assert.equal((await api('GET', '/api/app/bukh/home')).status, 401);
  assert.equal((await api('GET', '/api/app/bukh/home', { token: (await linked()).token })).body.state, 'normal');
});

test('дагах, мэдэгдлийн тохиргоо', async () => {
  const { token } = await register();
  const w = await h.wrestler();
  for (let i = 0; i < 2; i++) assert.equal((await api('PUT', `/api/app/me/follows/${w.id}`, { token })).status, 200);
  assert.deepEqual((await api('GET', '/api/app/me/follows', { token })).body.map((x) => x.id), [w.id]);
  await api('DELETE', `/api/app/me/follows/${w.id}`, { token });
  assert.deepEqual((await api('GET', '/api/app/me/follows', { token })).body, []);
  assert.equal((await api('PUT', '/api/app/me/follows/999999', { token })).status, 404);
  assert.deepEqual((await api('PUT', '/api/app/me/notification-settings', { token, body: { newTournament: true } })).body,
    { followedMatch: true, followedResult: true, newTournament: true });
  assert.deepEqual((await api('GET', '/api/app/me/notifications', { token })).body.items, []);
});

const SECRET_KEYS = /"(phone|userId|user_id|user|photoFile|idPhoto|passwordHash|tokenVersion|readyAt|redReadyAt|blueReadyAt)"/;
test('нийтийн хариунд утас, userId, хувийн зураг хэзээ ч гарахгүй', async () => {
  const me = await linked();
  const title = await db.Title.create({ name: 'Аймгийн арслан', level: 'aimag', order: 5 });
  await me.w.update({ titleId: title.id });
  const role = await register();
  const sentRole = await api('POST', '/api/app/me/role-request', { token: role.token, body: { name: 'Г.Даваадорж', aimag: 'Төв' }, file: { buffer: JPG } });
  assert.equal(sentRole.status, 201, JSON.stringify(sentRole.body));
  const sentTitle = await api('POST', '/api/app/bukh/title-requests', { token: me.token, body: { titleId: title.id, year: 2022, naadam: 'Наадам' }, file: { buffer: JPG } });
  assert.equal(sentTitle.status, 201, JSON.stringify(sentTitle.body));
  const files = [(await db.RoleRequest.findByPk(sentRole.body.id)).photo, (await db.TitleRequest.findByPk(sentTitle.body.id)).photo];

  const { t, list } = await h.tournament({ n: 3 });
  await db.Entry.create({ tournamentId: t.id, wrestlerId: me.w.id, status: 'approved' });
  await h.begin(t.id);
  const mine = await db.Match.findOne({ where: { tournamentId: t.id, [Op.or]: [{ redId: me.w.id }, { blueId: me.w.id }] } });
  await bracket.setReady(me.w.id, mine.id, true);
  await db.PointEntry.create({ wrestlerId: me.w.id, date: h.today(), points: 10, source: 'import' });

  const urls = ['home', 'tournaments', `tournaments/${t.id}`, 'wrestlers?limit=100', `wrestlers/${me.w.id}`, `wrestlers/${list[0].id}`, 'ranking', 'point-rules'];
  for (const url of urls) {
    const r = await api('GET', `/api/app/${url}`);
    assert.equal(r.status, 200, url);
    const text = JSON.stringify(r.body);
    assert.doesNotMatch(text, SECRET_KEYS, url);
    for (const secret of [me.phone, role.phone, ...files]) assert.ok(!text.includes(secret), `${url}: ${secret}`);
  }
  // Файлын нэрийг мэдсэн ч нийтийн хаягаар авахгүй
  for (const f of files) for (const p of [`/uploads/${f}`, `/uploads/..%2Fprivate%2F${f}`, `/private/${f}`]) assert.equal((await api('GET', p)).status >= 400, true, p);
  // Илгээсэн хүнд нь ч файлын нэр буцаахгүй
  assert.ok(!JSON.stringify([sentRole.body, sentTitle.body]).includes(files[0]));

  const url = `/api/admin/requests/roles/${sentRole.body.id}/photo`;
  assert.equal((await api('GET', url)).status, 401);
  assert.equal((await api('GET', url, { token: role.token })).status, 401);
  const photo = await api('GET', url, { token: staff });
  assert.equal(photo.status, 200);
  assert.deepEqual(photo.body, JPG);
  assert.match(photo.headers.get('cache-control'), /no-store/);
});

test('зураг: агуулгаар шалгана, 5MB, алдаа гарвал файл үлдэхгүй', async () => {
  const { token } = await register();
  const send = (buffer, body = { name: 'А', aimag: 'Төв' }) => api('POST', '/api/app/me/role-request', { token, body, file: { buffer, name: 'x.jpg' } });
  const count = () => fs.readdirSync(process.env.PRIVATE_DIR).length;
  const before = count();
  assert.equal((await send(Buffer.from('<svg onload=alert(1)>'))).status, 400);
  assert.equal((await send(Buffer.concat([JPG, Buffer.alloc(5 * 1024 * 1024)]))).status, 400);
  assert.equal((await send(JPG, { name: '' })).status, 400);
  assert.equal((await api('POST', '/api/app/me/role-request', { token, body: { name: 'А', aimag: 'Төв' } })).status, 400);
  assert.equal(count(), before);
  assert.equal((await send(JPG)).status, 201);
  assert.equal((await send(JPG)).status, 409);
  assert.equal(count(), before + 1);
});

test('акаунт устгах: хувийн мэдээлэл бүгд арилна, бөх үлдэнэ', async () => {
  const me = await linked();
  await api('PUT', `/api/app/me/follows/${me.w.id}`, { token: me.token });
  await db.RoleRequest.create({ userId: me.user.id, name: 'А', aimag: 'Б', photo: 'gone.jpg', status: 'approved' });
  fs.writeFileSync(`${process.env.PRIVATE_DIR}/gone.jpg`, JPG);
  const to = h.nextPhone();
  await api('POST', '/api/app/bukh/phone-code', { token: me.token, body: { phone: to, password: 'password-1' } });
  assert.equal((await api('POST', '/api/app/bukh/profile-changes', { token: me.token, body: { field: 'phone', value: to, password: 'password-1', code: '1234' } })).status, 201);
  assert.equal((await api('DELETE', '/api/app/me', { token: me.token, body: { password: 'буруу-нууц' } })).status, 400);
  assert.equal((await api('DELETE', '/api/app/me', { token: me.token })).status, 400);
  assert.equal((await api('DELETE', '/api/app/me', { token: me.token, body: { password: 'password-1' } })).status, 200);
  assert.equal((await api('GET', '/api/app/me', { token: me.token })).status, 401);
  assert.equal((await me.w.reload()).userId, null);
  assert.equal(await db.ProfileChange.count({ where: { wrestlerId: me.w.id } }), 0);
  assert.ok(!fs.existsSync(`${process.env.PRIVATE_DIR}/gone.jpg`));
  assert.equal((await api('GET', `/api/app/wrestlers/${me.w.id}`)).status, 200);
});

test('админ: тэмцээн үүсгэхээс дуусгах хүртэл API-аар', async () => {
  const me = await linked();
  const others = await h.wrestlers(2);
  const rule = await h.pointRule();
  const post = (url, body, token = staff) => api('POST', `/api/admin/${url}`, { token, body });
  const data = { name: 'API цом', date: h.addDays(h.today(), 10), location: 'Өргөө', size: 4, pointRuleId: rule.id };
  assert.equal((await post('tournaments', { ...data, registrationClosesAt: h.addDays(h.today(), 11) })).status, 400);
  let t = (await post('tournaments', data)).body;
  assert.equal(t.status, 'draft');
  assert.equal((await api('GET', `/api/app/tournaments/${t.id}`)).status, 404);
  await post(`tournaments/${t.id}/publish`);
  assert.equal((await api('POST', `/api/app/bukh/tournaments/${t.id}/entry`, { token: me.token })).status, 201);
  assert.equal((await api('POST', `/api/app/bukh/tournaments/${t.id}/entry`, { token: me.token })).status, 409);
  const { items } = (await api('GET', `/api/admin/requests/entries?tournamentId=${t.id}`, { token: staff })).body;
  assert.equal((await post(`requests/entries/${items[0].id}/approve`)).body.status, 'approved');
  assert.equal((await post(`requests/entries/${items[0].id}/approve`)).status, 409);
  await db.Entry.bulkCreate(others.map((w) => ({ tournamentId: t.id, wrestlerId: w.id, status: 'approved' })));
  await post(`tournaments/${t.id}/close`);
  assert.equal((await post(`tournaments/${t.id}/draw`)).body.rounds[0].total, 2);
  // Эхлэхээс өмнөх оноолт нийтэд гарахгүй
  assert.deepEqual((await api('GET', `/api/app/tournaments/${t.id}`)).body.rounds, []);
  const drawn = (await api('GET', `/api/admin/tournaments/${t.id}`, { token: staff })).body;
  assert.equal((await post(`tournaments/${t.id}/start`, { drawKey: 'x' })).status, 409);
  t = (await post(`tournaments/${t.id}/start`, { drawKey: drawn.drawKey })).body;
  assert.equal(t.status, 'live');
  const m = t.rounds[0].matches.find((x) => x.status === 'pending');
  assert.equal((await post(`matches/${m.id}/start`)).body.match.status, 'live');
  assert.equal((await post(`matches/${m.id}/result`, { winnerId: 999999 })).status, 400);
  assert.equal((await post(`matches/${m.id}/result`, { winnerId: m.red.id })).body.roundDone, true);
  assert.equal((await post(`matches/${m.id}/result`, { winnerId: m.red.id })).status, 409);
  assert.equal((await post(`matches/${m.id}/undo`)).status, 200);
  assert.equal((await post(`matches/${m.id}/result`, { winnerId: m.blue.id })).status, 200);
  t = (await api('GET', `/api/admin/tournaments/${t.id}`, { token: staff })).body;
  const [final] = t.rounds[1].matches;
  assert.equal((await post(`matches/${final.id}/result`, { winnerId: final.red.id })).status, 409); // батлаагүй
  assert.equal((await post(`tournaments/${t.id}/confirm-round`, { round: 2, drawKey: t.drawKey })).status, 200);
  assert.equal((await post(`tournaments/${t.id}/finish`)).status, 409);
  assert.equal((await post(`matches/${final.id}/result`, { winnerId: final.red.id })).body.final, true);
  assert.equal((await post(`tournaments/${t.id}/finish`)).body.champion.id, final.red.id);
  assert.equal((await post(`tournaments/${t.id}/cancel`)).status, 409);
  const log = (await api('GET', '/api/admin/audit?action=undo', { token: owner })).body.items;
  assert.ok(log.some((l) => l.entityId === m.id && l.adminName === 'Тест staff' && l.createdAt));
});

test('"Ирлээ" админд харагдана', async () => {
  const me = await linked();
  const { t } = await h.tournament({ n: 1 });
  await db.Entry.create({ tournamentId: t.id, wrestlerId: me.w.id, status: 'approved' });
  await h.begin(t.id);
  const body = { matchId: (await api('GET', '/api/app/bukh/home', { token: me.token })).body.match.id };
  assert.ok((await api('POST', '/api/app/bukh/ready', { token: me.token, body })).body.readyAt);
  const [m] = (await api('GET', `/api/admin/tournaments/${t.id}`, { token: staff })).body.rounds[0].matches;
  assert.ok(m.red.id === me.w.id ? m.redReadyAt && !m.blueReadyAt : m.blueReadyAt && !m.redReadyAt);
  assert.equal((await api('DELETE', '/api/app/bukh/ready', { token: me.token, body })).body.readyAt, null);
});

test('эрх: ажилтан, онооны дүрэм, audit зөвхөн owner', async () => {
  const rule = await h.pointRule();
  for (const [method, url] of [['GET', 'admins'], ['GET', 'audit'], ['PUT', `point-rules/${rule.id}`]]) {
    assert.equal((await api(method, `/api/admin/${url}`, { token: staff, body: method === 'PUT' ? { name: 'x' } : undefined })).status, 403, url);
  }
  assert.equal((await api('GET', '/api/admin/point-rules', { token: staff })).status, 200);
  const made = await api('POST', '/api/admin/admins', { token: owner, body: { name: 'Шинэ', username: 'shine', password: 'password-1' } });
  assert.deepEqual([made.status, made.body.role], [201, 'staff']);
  const bad = await api('PUT', `/api/admin/point-rules/${rule.id}`, { token: owner, body: { pointsByRoundsWon: { 1: -5 } } });
  assert.equal(bad.status, 400);
  const mine = (await api('GET', '/api/admin/me', { token: owner })).body;
  assert.equal((await api('PUT', `/api/admin/admins/${mine.id}`, { token: owner, body: { role: 'staff' } })).status, 400);
});

test('бөх CRUD, зураг, барилдсан бөхийг устгахгүй', async () => {
  const made = await api('POST', '/api/admin/wrestlers', { token: staff, body: { name: 'Ш.Бөх', aimag: 'Увс', height: 190 } });
  assert.deepEqual([made.status, made.body.title.name], [201, 'Залуу бөх']);
  const url = `/api/admin/wrestlers/${made.body.id}`;
  const photo = await api('POST', `${url}/photo`, { token: staff, file: { buffer: JPG } });
  assert.match(photo.body.photo, /^\/uploads\/.+\.jpg$/);
  assert.equal((await api('GET', photo.body.photo)).status, 200);
  assert.equal((await api('PUT', url, { token: staff, body: { titleId: 999999 } })).status, 400);
  await db.PointEntry.create({ wrestlerId: made.body.id, date: h.today(), points: 1, source: 'import' });
  assert.equal((await api('DELETE', url, { token: staff })).status, 409);
  await db.PointEntry.destroy({ where: { wrestlerId: made.body.id } });
  assert.equal((await api('DELETE', url, { token: staff })).status, 200);
  assert.equal((await api('GET', photo.body.photo)).status, 404);
});

test('буруу оролт 4xx, 500 биш', async () => {
  for (const url of ['wrestlers/abc', 'wrestlers/99999999999', 'tournaments/0', 'nope']) assert.equal((await api('GET', `/api/app/${url}`)).status, 404, url);
  for (const url of ['wrestlers?page=0', 'ranking?year=abc', 'ranking?level=x', 'wrestlers?q=%00', 'wrestlers?q=a&q=b']) assert.equal((await api('GET', `/api/app/${url}`)).status, 400, url);
  assert.equal((await api('GET', '/api/app/wrestlers?q=%25')).body.total, 0);
  assert.equal((await api('GET', '/api/admin/requests/constructor', { token: staff })).status, 404);
});

test('илгээгдээгүй дүнг шалгах: GET match хэн, юу оруулсныг хэлнэ', async () => {
  const { t } = await h.tournament({ n: 2 });
  await h.begin(t.id);
  const m = await db.Match.findOne({ where: { tournamentId: t.id } });
  const url = `/api/admin/matches/${m.id}`;
  const seen = { redId: m.redId, blueId: m.blueId, undoNo: 0 };
  let r = (await api('GET', url, { token: staff })).body;
  assert.deepEqual([r.match.status, r.match.undoNo, r.resultBy, r.tournament.roundConfirmed], ['pending', 0, null, true]);
  await api('POST', `${url}/result`, { token: owner, body: { winnerId: m.blueId } });
  r = (await api('GET', url, { token: staff })).body;
  assert.deepEqual([r.match.winnerId, r.resultBy], [m.blueId, 'Тест owner']);
  assert.equal((await api('POST', `${url}/result`, { token: staff, body: { winnerId: m.redId, ...seen } })).status, 409);
  await api('POST', `${url}/undo`, { token: owner });
  r = (await api('GET', url, { token: staff })).body;
  assert.deepEqual([r.match.winnerId, r.match.undoNo, r.resultBy], [null, 1, null]);
  assert.equal((await api('POST', `${url}/result`, { token: staff, body: { winnerId: m.redId, ...seen } })).status, 409);
  assert.equal((await api('GET', '/api/admin/matches/999999', { token: staff })).status, 404);
});

test('цолны түүх: нэмэх, устгах, audit; устгахад одоогийн цолыг ажилтан сонгоно', async () => {
  const [low, high] = await db.Title.bulkCreate([['Ц1', 101], ['Ц2', 102]].map(([name, order]) => ({ name, order, level: 'uls' })));
  const w = await h.wrestler();
  const url = `/api/admin/wrestlers/${w.id}/titles`;
  const add = (titleId, year = 2020) => api('POST', url, { token: staff, body: { titleId, year, naadam: 'Улсын наадам' } });
  assert.equal((await add(high.id)).status, 201);
  assert.equal((await add(low.id)).body.wrestler.title.id, high.id); // доод цол одоогийнхыг бууруулахгүй
  assert.equal((await add(high.id)).status, 409);
  assert.equal((await add(999999)).status, 400);
  assert.equal((await add(low.id, 2999)).status, 400);
  const rows = (await api('GET', url, { token: staff })).body;
  assert.equal(rows.length, 2);
  const row = rows.find((x) => x.title.id === high.id);
  const removed = await api('DELETE', `${url}/${row.id}`, { token: staff });
  assert.deepEqual([removed.status, removed.body.titles.length, removed.body.wrestler.title.id], [200, 1, high.id]);
  assert.equal((await api('DELETE', `${url}/${row.id}`, { token: staff })).status, 404);
  // Өөр бөхийн мөрийг энэ хаягаар устгахгүй
  const other = await h.wrestler();
  assert.equal((await api('DELETE', `/api/admin/wrestlers/${other.id}/titles/${rows[0].id}`, { token: staff })).status, 404);
  const chosen = await api('PUT', `/api/admin/wrestlers/${w.id}`, { token: staff, body: { titleId: low.id } });
  assert.equal(chosen.body.title.id, low.id);
  const log = await db.AuditLog.findAll({ where: { entity: 'wrestler', entityId: w.id, action: ['title_add', 'title_delete'] }, order: [['id', 'ASC']] });
  assert.deepEqual(log.map((l) => [l.action, l.data.titleId]), [['title_add', high.id], ['title_add', low.id], ['title_delete', high.id]]);
});

test('бөхийг хэрэглэгчээс салгах: зөвхөн owner, хэнтэй холбогдсон нь админд харагдана', async () => {
  const me = await linked();
  const url = `/api/admin/wrestlers/${me.w.id}`;
  assert.deepEqual((await api('GET', url, { token: staff })).body.user, { name: 'Тэмүүлэн', phone: me.phone });
  assert.equal((await api('DELETE', `${url}/user`, { token: staff })).status, 403);
  assert.equal((await api('DELETE', `${url}/user`, { token: owner })).body.linked, false);
  assert.equal((await api('GET', '/api/app/bukh/home', { token: me.token })).status, 403);
  assert.equal((await api('DELETE', `${url}/user`, { token: owner })).status, 409);
});

test('сануулга: асаах, унтраах, огноо дагана, цуцлахад устна', async () => {
  const { token } = await register();
  const other = await register();
  const { t } = await h.tournament({ status: 'registration', date: h.addDays(h.today(), 12) });
  const url = `/api/app/me/reminders/${t.id}`;
  const list = async (who = token) => (await api('GET', '/api/app/me/reminders', { token: who })).body.map((r) => [r.tournament.id, r.tournament.date]);
  assert.equal((await api('PUT', url)).status, 401);
  assert.deepEqual(await list(), []);
  for (let i = 0; i < 2; i++) assert.deepEqual((await api('PUT', url, { token })).body, { on: true });
  assert.deepEqual(await list(), [[t.id, t.date]]);
  assert.deepEqual(await list(other.token), []);

  const moved = h.addDays(h.today(), 20);
  assert.equal((await api('PUT', `/api/admin/tournaments/${t.id}`, { token: staff, body: { date: moved } })).status, 200);
  assert.deepEqual(await list(), [[t.id, moved]]);

  for (let i = 0; i < 2; i++) assert.deepEqual((await api('DELETE', url, { token })).body, { on: false });
  assert.deepEqual(await list(), []);

  await api('PUT', url, { token });
  assert.equal((await api('POST', `/api/admin/tournaments/${t.id}/cancel`, { token: staff })).status, 200);
  assert.deepEqual(await list(), []);
  assert.equal(await db.TournamentReminder.count({ where: { tournamentId: t.id } }), 0);
  assert.equal((await api('PUT', url, { token })).status, 409);
  for (const status of ['draft', 'live', 'finished']) {
    const x = (await h.tournament({ status })).t;
    assert.equal((await api('PUT', `/api/app/me/reminders/${x.id}`, { token })).status, status === 'draft' ? 404 : 409, status);
  }
  assert.equal((await api('PUT', '/api/app/me/reminders/999999', { token })).status, 404);

  // Бүртгэлээ устгахад сануулга нь ч устна
  const next = (await h.tournament({ status: 'closed', date: h.addDays(h.today(), 3) })).t;
  await api('PUT', `/api/app/me/reminders/${next.id}`, { token });
  assert.equal((await api('DELETE', '/api/app/me', { token, body: { password: 'password-1' } })).status, 200);
  assert.equal(await db.TournamentReminder.count({ where: { tournamentId: next.id } }), 0);
});
