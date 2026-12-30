const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const h = require('./helpers');
const seed = require('../src/seed');
const demo = require('../src/demoAccounts');
const { privateDir } = require('../src/config/env');

const PASSWORD = 'demo-accounts-pass';
const FAN = '00000001';
const BUKH = '00000002';
const { db } = h;

before(async () => {
  await h.setup();
  process.env.ADMIN_PASSWORD = 'seed-admin-pass';
  process.env.DEMO_PASSWORD = 'seed-demo-pass';
  await seed();
});
after(h.teardown);
beforeEach(async () => {
  process.env.DEMO_PASSWORD = PASSWORD;
  await demo.create();
});

const login = (phone, password = PASSWORD) => h.api('POST', '/api/app/auth/login', { body: { phone, password } });
const tokenOf = async (phone) => {
  const r = await login(phone);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body.token;
};
const status = async (url, token) => (await h.api('GET', url, { token })).status;
const user = (phone) => db.User.findOne({ where: { phone } });
const demoWrestler = () => db.Wrestler.findOne({ where: { name: 'Д.Демобөх' } });
// Бүх хүснэгтийн бүх мөр
const snapshot = async () => {
  const out = {};
  for (const [name, Model] of Object.entries(db.sequelize.models)) {
    out[name] = (await Model.findAll({ order: [['id', 'ASC']] })).map((r) => JSON.stringify(r.get({ plain: true })));
  }
  return out;
};
// Seed-ийн онооны дүрэмтэй хоосон тэмцээн
const tournament = async () => db.Tournament.create({
  name: 'Тест цом', date: h.today(), size: 64, status: 'registration', pointRuleId: (await db.PointRule.findOne()).id,
});
const noLeftovers = async () => {
  assert.equal(await db.User.count({ where: { phone: [FAN, BUKH] } }), 0);
  assert.equal(await demoWrestler(), null);
};

test('хоёулаа нэвтэрнэ: үзэгч 3 өндөр цолтой бөхийг дагасан, бөх нь зохиомол бөхтэй холбогдсон', async () => {
  const fan = (await login(FAN)).body.user;
  assert.deepEqual([fan.name, fan.following, fan.wrestler], ['Демо үзэгч', 3, null]);
  const follows = (await h.api('GET', '/api/app/me/follows', { token: await tokenOf(FAN) })).body;
  const all = await db.Wrestler.findAll({ include: ['title'] });
  const top = all.map((w) => w.title?.order ?? 0).sort((a, b) => b - a).slice(0, 3);
  const order = (id) => all.find((w) => w.id === id).title.order;
  assert.deepEqual(follows.map((w) => order(w.id)).sort((a, b) => b - a), top);

  const bukh = (await login(BUKH)).body.user;
  assert.deepEqual([bukh.name, bukh.wrestler.name, bukh.wrestler.title.name], ['Демо бөх', 'Д.Демобөх', 'Аймгийн арслан']);
  const page = (await h.api('GET', `/api/app/wrestlers/${bukh.wrestler.id}`)).body;
  assert.equal(page.club, 'Демо дэвжээ');
  assert.equal(page.titles.length, 3);
  assert.equal(page.naadam.length, 3);
  assert.deepEqual(page.season, { year: 2026, bouts: 35, wins: 24, losses: 11 });
});

test('бөхийн хэсэг зөвхөн демо бөхөд нээгдэнэ; админ API хоёуланг нь хаана', async () => {
  const [fan, bukh] = [await tokenOf(FAN), await tokenOf(BUKH)];
  for (const page of ['home', 'tournaments', 'entries', 'record', 'titles', 'profile']) {
    assert.equal(await status(`/api/app/bukh/${page}`, bukh), 200, page);
    assert.equal(await status(`/api/app/bukh/${page}`, fan), 403, page);
  }
  for (const token of [fan, bukh]) {
    for (const page of ['wrestlers', 'requests', 'tournaments', 'admins', 'audit']) {
      assert.equal(await status(`/api/admin/${page}`, token), 401, page);
    }
  }
  for (const phone of [FAN, BUKH]) {
    assert.equal((await h.api('POST', '/api/admin/login', { body: { username: phone, password: PASSWORD } })).status, 401);
    assert.equal(await db.Admin.count({ where: { username: phone } }), 0);
  }
});

test('бусад өгөгдөл хэвээр: үүсгэхэд зөвхөн нэмнэ, --remove яг хуучин байдалд нь буцаана', async () => {
  await demo.remove();
  const old = await snapshot();
  await demo.create();
  const now = await snapshot();
  for (const [name, rows] of Object.entries(old)) assert.deepEqual(now[name].slice(0, rows.length), rows, name);
  const added = Object.fromEntries(Object.keys(now).map((n) => [n, now[n].length - old[n].length]).filter(([, n]) => n));
  assert.deepEqual(added, { User: 2, Follow: 3, Wrestler: 1, WrestlerTitle: 3, NaadamResult: 3, SeasonRecord: 1 });
  assert.deepEqual(await demo.remove(), { accounts: 2, wrestler: 'deleted' });
  assert.deepEqual(await snapshot(), old);
});

test('хоёр удаа ажиллуулахад юу ч өөрчлөгдөхгүй, нэвтэрсэн утас гарахгүй', async () => {
  const tokens = [await tokenOf(FAN), await tokenOf(BUKH)];
  const old = await snapshot();
  await demo.create();
  assert.deepEqual(await snapshot(), old);
  for (const token of tokens) assert.equal(await status('/api/app/me', token), 200);
});

test('солигдсон нууц үг DEMO_PASSWORD болж, хуучин төхөөрөмж гарна; нөгөө акаунт хэвээр', async () => {
  const [fan, bukh] = [await tokenOf(FAN), await tokenOf(BUKH)];
  const changed = await h.api('POST', '/api/app/me/password', { token: fan, body: { current: PASSWORD, password: 'someone-else-1' } });
  assert.equal(changed.status, 200);
  assert.equal((await login(FAN)).status, 401);
  await demo.create();
  assert.equal((await login(FAN)).status, 200);
  assert.equal((await login(FAN, 'someone-else-1')).status, 401);
  assert.equal(await status('/api/app/me', changed.body.token), 401);
  assert.equal(await status('/api/app/me', bukh), 200);
});

test('апп-аас устгасан акаунтууд сэргэнэ, бөх давхардахгүй', async () => {
  const { id } = await demoWrestler();
  // Дэвжээгээ сольсон байсан ч мөн бөхөө олно
  await db.Wrestler.update({ club: 'Өөр дэвжээ' }, { where: { id } });
  for (const phone of [FAN, BUKH]) {
    const r = await h.api('DELETE', '/api/app/me', { token: await tokenOf(phone), body: { password: PASSWORD } });
    assert.equal(r.status, 200);
  }
  assert.equal((await demoWrestler()).userId, null);
  await demo.create();
  assert.equal((await login(FAN)).body.user.following, 3);
  assert.equal((await login(BUKH)).body.user.wrestler.id, id);
  assert.equal(await db.Wrestler.count({ where: { name: 'Д.Демобөх' } }), 1);
  await db.Wrestler.update({ club: 'Демо дэвжээ' }, { where: { id } });
});

test('жинхэнэ бөхтэй хэзээ ч холбохгүй: зогсоно, юу ч өөрчлөхгүй', async () => {
  const real = await h.wrestler({ name: 'Жинхэнэ бөх', userId: (await user(FAN)).id });
  await db.User.update({ name: 'Өөр нэр' }, { where: { phone: FAN } });
  const old = await snapshot();
  await assert.rejects(demo.create(), /Жинхэнэ бөх/);
  assert.deepEqual(await snapshot(), old);
  await real.destroy();

  // Ижил нэртэй өөр бөхийг ч демо гэж андуурахгүй
  const mine = await demoWrestler();
  const same = await h.wrestler({ name: 'Д.Демобөх', birthDate: '1990-05-05' });
  await demo.remove();
  assert.ok(await db.Wrestler.findByPk(same.id));
  await demo.create();
  await same.reload();
  assert.equal(same.userId, null);
  assert.equal(await db.Wrestler.findByPk(mine.id), null);
  await same.destroy();

  // Зохиомол бөх нь өөр хүнтэй холбогдсон бол түүнийг нь булаахгүй
  const other = await db.User.create({ name: 'Өөр хүн', phone: h.nextPhone() });
  const w = await demoWrestler();
  await w.update({ userId: other.id });
  await assert.rejects(demo.create(), /өөр хэрэглэгчтэй/);
  await assert.rejects(demo.remove(), /өөр хэрэглэгчтэй/);
  await w.update({ userId: null });
  await other.destroy();
});

test('--remove: тэмцээний бүртгэл, код, хувийн зураг хамт устна; дахин ажиллуулж болно', async () => {
  const w = await demoWrestler();
  const t = await tournament();
  await db.Entry.create({ tournamentId: t.id, wrestlerId: w.id });
  await h.api('POST', '/api/app/auth/reset/code', { body: { phone: BUKH } });
  const title = await db.Title.findOne({ where: { name: 'Улсын начин' } });
  const sent = await h.api('POST', '/api/app/bukh/title-requests', {
    token: await tokenOf(BUKH), body: { titleId: title.id, year: 2025, naadam: 'Улсын наадам' }, file: { buffer: h.JPG },
  });
  assert.equal(sent.status, 201);
  const file = path.join(privateDir, (await db.TitleRequest.findOne({ where: { wrestlerId: w.id } })).photo);
  assert.ok(fs.existsSync(file));

  assert.deepEqual(await demo.remove(), { accounts: 2, wrestler: 'deleted' });
  await noLeftovers();
  assert.equal(fs.existsSync(file), false);
  assert.equal(await db.Entry.count({ where: { tournamentId: t.id } }), 0);
  assert.equal(await db.SmsCode.count({ where: { phone: [FAN, BUKH] } }), 0);
  assert.equal((await login(BUKH)).status, 401);
  assert.deepEqual(await demo.remove(), { accounts: 0, wrestler: 'none' });
});

for (const kind of ['барилдаантай', 'оноотой']) {
  test(`--remove: ${kind} бөх үлдэж, зөвхөн акаунтууд устна; дахин үүсгэхэд мөн бөхтэйгөө холбогдоно`, async () => {
    const w = await demoWrestler();
    const row = kind === 'оноотой'
      ? await db.PointEntry.create({ wrestlerId: w.id, date: '2026-01-01', points: 5, source: 'import' })
      : await db.Match.create({
        tournamentId: (await tournament()).id, round: 1, position: 1, redId: (await h.wrestler()).id, blueId: w.id,
      });
    assert.deepEqual(await demo.remove(), { accounts: 2, wrestler: 'kept' });
    assert.equal(await user(BUKH), null);
    const kept = await demoWrestler();
    assert.deepEqual([kept.id, kept.userId], [w.id, null]);
    assert.equal(await db.WrestlerTitle.count({ where: { wrestlerId: w.id } }), 3);
    await demo.create();
    assert.equal((await demoWrestler()).userId, (await user(BUKH)).id);
    await row.destroy();
  });
}

test('команд: нууц үггүй, богино, урт, буруу сонголт бол зогсоно; production-д ч ажиллана', async () => {
  await demo.remove();
  const run = (args, env) => spawnSync(process.execPath, [path.join(__dirname, '../src/demoAccounts.js'), ...args], {
    env: { ...process.env, ...env }, encoding: 'utf8',
  });
  const fails = (args, env, message) => {
    const r = run(args, env);
    assert.equal(r.status, 1);
    assert.match(r.stderr, message);
  };
  fails([], { DEMO_PASSWORD: '' }, /DEMO_PASSWORD тохируулаагүй/);
  fails([], { DEMO_PASSWORD: '1234567' }, /8-72 тэмдэгт/);
  fails([], { DEMO_PASSWORD: 'x'.repeat(73) }, /8-72 тэмдэгт/);
  fails(['--delete'], {}, /Хэрэглээ/);
  await noLeftovers();

  const made = run([], { NODE_ENV: 'production' });
  assert.equal(made.status, 0, made.stderr);
  assert.ok(!made.stdout.includes(PASSWORD));
  assert.equal((await login(BUKH)).status, 200);
  // Устгахад нууц үг хэрэггүй
  const removed = run(['--remove'], { DEMO_PASSWORD: '' });
  assert.equal(removed.status, 0, removed.stderr);
  await noLeftovers();
});
