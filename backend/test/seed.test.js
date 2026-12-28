const { test, before, after, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const h = require('./helpers');
const seed = require('../src/seed');
const migrate = require('../src/migrate');
const { configError } = require('../src/config/env');

const DAY = '2026-12-28T04:00:00Z';
process.env.ADMIN_PASSWORD = 'seed-admin-pass';
process.env.DEMO_PASSWORD = 'seed-demo-pass';

before(async () => {
  await h.setup();
  h.at(DAY);
  await seed();
});
after(h.teardown);
afterEach(() => h.at(DAY));

const get = async (url, token) => {
  const r = await h.api('GET', url, { token });
  assert.equal(r.status, 200, `${url} ${JSON.stringify(r.body)}`);
  return r.body;
};
const byName = async (name) => (await get(`/api/app/wrestlers?q=${encodeURIComponent(name)}`)).items[0];
const login = async (phone) => (await h.api('POST', '/api/app/auth/login', { body: { phone, password: 'seed-demo-pass' } })).body.token;
const plain = (items) => items.map((r) => `${r.rank} ${r.wrestler?.name ?? r.name} ${r.total}`).sort();

test('чансаа expectedRanking-тай яг таарна (4, 4, 6)', async () => {
  const r = await get('/api/app/ranking?limit=100');
  assert.equal(r.year, 2026);
  assert.deepEqual(plain(r.items), plain(h.demo.expectedRanking));
  const uls = await get('/api/app/ranking?level=uls&limit=100');
  assert.ok(uls.items.every((x) => x.wrestler.title.level === 'uls'));
  assert.equal(uls.items[0].rank, 1);
});

test('1-р сарын 1: чансаа, нүүр, бөхийн хуудас, миний амжилт бүгд 2026 хэвээр', async () => {
  h.at('2027-01-01T04:00:00Z');
  const r = await get('/api/app/ranking?limit=100');
  assert.deepEqual([r.year, r.currentYear], [2026, 2027]);
  assert.deepEqual(plain(r.items), plain(h.demo.expectedRanking));
  assert.deepEqual((await get('/api/app/home')).ranking.year, 2026);
  assert.deepEqual((await get('/api/app/ranking?year=2027')).items, []);
  const w = await get(`/api/app/wrestlers/${(await byName('Хасбаатар')).id}`);
  assert.deepEqual(w.rank, { year: 2026, rank: 6, total: 1700 });
  assert.deepEqual(w.season, { year: 2026, bouts: 54, wins: 38, losses: 16 });
  const record = await get('/api/app/bukh/record', await login('88110000'));
  assert.deepEqual([record.rank.year, record.season.year], [2026, 2026]);
  assert.equal(record.points.length, 4);
  // Бөхийн нүүр, энгийн өдөр
  const t = await h.db.Tournament.findOne({ where: { status: 'live' } });
  await t.update({ status: 'finished' });
  const home = await get('/api/app/bukh/home', await login('88110000'));
  await t.update({ status: 'live' });
  assert.equal(home.state, 'normal');
  assert.ok(home.currentYear >= home.season.year);
  assert.deepEqual(home.rank, { year: 2026, rank: 6, total: 1700 });
  assert.deepEqual(home.season, { year: 2026, bouts: 54, wins: 38, losses: 16 });
  assert.equal(home.nextTournament.name, 'Өвлийн баярын барилдаан');
  assert.deepEqual([home.nextTitle.name, home.nextTitle.naadamRounds, home.nextTitle.bestNaadamRounds], ['Улсын начин', 5, 3]);
});

test('бөхийн хуудас дизайнтай таарна', async () => {
  const w = await get(`/api/app/wrestlers/${(await byName('Тэнгисболд')).id}`);
  assert.deepEqual(w.season, { year: 2026, bouts: 75, wins: 61, losses: 14 });
  assert.deepEqual([w.age, w.birthYear, w.height, w.weight, w.sum], [29, 1997, 186, 128, 'Тариалан']);
  assert.deepEqual(w.titles.map((t) => t.year), [2025, 2023, 2021, 2019, 2017, 2015]);
  assert.equal(w.naadam[1].title.name, 'Улсын гарьд');
  assert.equal(w.beatenToday.length, 4);
  assert.deepEqual([w.now.state, w.now.round], ['advanced', 5]);
});

test('нүүр: амьд тэмцээн, дараагийнх', async () => {
  const home = await get('/api/app/home');
  assert.equal(home.state, 'live');
  assert.equal(home.serverTime, new Date(DAY).toISOString());
  assert.equal(home.live.finalWinner, null);
  assert.equal(home.live.remaining, 6);
  assert.deepEqual(home.live.live.map((m) => [m.red.name, m.blue.name]), [['Э.Мөнгөнхүү', 'С.Бүргэдхүү']]);
  assert.deepEqual(home.live.next.map((m) => [m.red.name, m.blue.name]), [['Ж.Хасбаатар', 'О.Ундрахбилэг']]);
  assert.deepEqual(home.live.lastResults.slice(0, 2).map((m) => m.red.name), ['Д.Тэнгисболд', 'Г.Сүлдбаатар']);
  assert.deepEqual(home.upcoming.map((t) => [t.name, t.date, t.daysLeft, t.registration]), [
    ['Өвлийн баярын барилдаан', '2027-01-09', 12, 'open'], ['Хаврын цом', '2027-03-13', 75, 'opens_later'],
  ]);
  const t = await get(`/api/app/tournaments/${home.live.id}`);
  assert.deepEqual(t.rounds.map((r) => [r.total, r.done]), [[32, 32], [16, 16], [8, 8], [4, 2]]);
  // demo-data.json-ийн хосуудтай яг ижил
  const name = Object.fromEntries(h.demo.wrestlers.map((w) => [w.no, w.name]));
  assert.equal(t.round.round, 4);
  const rounds = await Promise.all(t.rounds.map(async (r) => (await get(`/api/app/tournaments/${t.id}?round=${r.round}`)).round));
  assert.deepEqual(rounds.map((r) => r.matches.map((m) => [m.red.name, m.blue.name])),
    h.demo.liveTournament.rounds.map((r) => r.matches.map((m) => [name[m.red], name[m.blue]])));
});

test('бөхийн нүүр: match_day → won → match_day, админы дүнгээр', async () => {
  const token = await login('88110000');
  let home = await get('/api/app/bukh/home', token);
  assert.equal(home.state, 'match_day');
  assert.equal(home.match.opponent.name, 'О.Ундрахбилэг');
  assert.match(home.match.opponent.cutout, /^\/uploads\//);
  const first = home.match.id;
  const ready = (matchId) => h.api('POST', '/api/app/bukh/ready', { token, body: { matchId } });
  assert.equal(home.ahead, 0);
  assert.equal(home.now.length, 1);
  assert.deepEqual(home.beatenToday.map((b) => b.opponent.name), ['М.Сэргэлэнбат', 'Ц.Равдан', 'А.Эрхэмбаяр']);

  const admin = (await h.api('POST', '/api/admin/login', { body: { username: process.env.ADMIN_USERNAME || 'admin', password: 'seed-admin-pass' } })).body.token;
  const win = (m, id) => h.api('POST', `/api/admin/matches/${m}/result`, { token: admin, body: { winnerId: id } });
  assert.equal((await win(home.match.id, home.wrestler.id)).status, 200);
  home = await get('/api/app/bukh/home', token);
  assert.deepEqual([home.state, home.nextRound, home.beaten.name, home.champion], ['won', 5, 'О.Ундрахбилэг', false]);

  const live = (await get('/api/app/home')).live.live[0];
  assert.equal((await win(live.id, live.red.id)).body.roundDone, true);
  // Даваа дууссан ч оноолтыг батлах хүртэл "Та яллаа": өрсөлдөгч нь хаана ч харагдахгүй
  home = await get('/api/app/bukh/home', token);
  assert.deepEqual([home.state, home.nextRound], ['won', 5]);
  assert.equal((await ready(first)).status, 409);
  const id = home.tournament.id;
  const hidden = await get(`/api/app/tournaments/${id}`);
  assert.deepEqual([hidden.currentRound, hidden.roundConfirmed, hidden.rounds.length, hidden.round.round, hidden.next.length, hidden.remaining], [5, false, 4, 4, 0, 4]);
  assert.equal((await get('/api/app/home')).live.next.length, 0);
  assert.deepEqual((await get(`/api/app/wrestlers/${home.wrestler.id}`)).now, { state: 'advanced', round: 5, tournamentId: id, wins: 4, onlyToday: true });

  const post = (action, body) => h.api('POST', `/api/admin/tournaments/${id}/${action}`, { token: admin, body });
  const draw = (await h.api('GET', `/api/admin/tournaments/${id}?round=current`, { token: admin })).body;
  assert.deepEqual([draw.rounds.length, draw.rounds[0].round, draw.rounds[0].matches.length, draw.canUndo, draw.lastResult.round], [1, 5, 2, true, 4]);
  assert.equal((await post('confirm-round', { round: 5 })).status, 400);
  assert.equal((await post('confirm-round', { round: 5, drawKey: 'хуучин' })).status, 409);
  assert.equal((await post('confirm-round', { round: 5, drawKey: draw.drawKey })).body.roundConfirmed, true);
  home = await get('/api/app/bukh/home', token);
  assert.equal(home.state, 'match_day');
  const second = home.match.id;
  assert.equal((await ready(second)).status, 200);

  // "Оноолтыг засах": дахин нуугдана
  assert.equal((await post('unconfirm-round')).body.roundConfirmed, false);
  assert.equal((await get('/api/app/bukh/home', token)).state, 'won');
  assert.equal((await ready(second)).status, 409);
  await post('confirm-round', { round: 5, drawKey: draw.drawKey });
  home = await get('/api/app/bukh/home', token);
  assert.deepEqual([home.state, home.round], ['match_day', 5]);
  // Өрсөлдөгчид нь ялагдвал out
  assert.equal((await win(home.match.id, home.match.opponent.id)).status, 200);
  home = await get('/api/app/bukh/home', token);
  assert.deepEqual([home.state, home.beatenToday.length], ['out', 4]);
});

test('Арслангийн дараагийн цол Аварга, Аваргын дараа цол байхгүй', async () => {
  const token = await login('88110000');
  const w = await h.db.Wrestler.findOne({ where: { name: 'Ж.Хасбаатар' } });
  const live = await h.db.Tournament.findOne({ where: { status: 'live' } });
  const title = async (name) => (await h.db.Title.findOne({ where: { name } })).id;
  const old = w.titleId;
  await live.update({ status: 'finished' });
  await w.update({ titleId: await title('Улсын арслан') });
  const next = (await get('/api/app/bukh/home', token)).nextTitle;
  assert.deepEqual([next.name, next.level, next.requirement], ['Улсын аварга', 'uls', 'Улсын наадамд хоёр дахь удаагаа түрүүлнэ']);
  await w.update({ titleId: await title('Улсын аварга') });
  assert.equal((await get('/api/app/bukh/home', token)).nextTitle, null);
  await w.update({ titleId: old });
  await live.update({ status: 'live' });
});

test('migrate: хуучин санд Улсын аварга нэг л удаа нэмэгдэнэ, хоосон санд нэмэхгүй', async () => {
  const { Title } = h.db;
  const plainTitles = async () => (await Title.findAll({ order: [['order', 'ASC']] })).map((t) => [t.name, t.level, t.order, t.requirement]);
  const seeded = await plainTitles();
  assert.deepEqual(seeded.at(-1), ['Улсын аварга', 'uls', 120, 'Улсын наадамд хоёр дахь удаагаа түрүүлнэ']);
  await migrate();
  assert.deepEqual(await plainTitles(), seeded);
  await Title.destroy({ where: { name: 'Улсын аварга' } });
  await migrate();
  await migrate();
  assert.deepEqual(await plainTitles(), seeded);
  // Ажилтны засварыг дарахгүй
  await Title.update({ requirement: 'Засварласан' }, { where: { name: 'Улсын аварга' } });
  await migrate();
  assert.equal((await plainTitles()).at(-1)[3], 'Засварласан');
  await Title.update({ requirement: seeded.at(-1)[3] }, { where: { name: 'Улсын аварга' } });
});

test('дахин ажиллуулахад юу ч нэмэхгүй; огноо ирээдүйд гарахгүй', async () => {
  assert.deepEqual(await seed(), { skipped: true });
  assert.equal(await h.db.Wrestler.count(), 64);
  assert.equal(seed.pastDate('11-14', '2027-01-05'), '2026-11-14');
  assert.equal(seed.pastDate('11-14', '2026-12-28'), '2026-11-14');
});

test('нууц үггүй бол ойлгомжтой алдаа, production-д ажиллахгүй', async () => {
  const run = (env) => spawnSync(process.execPath, [path.join(__dirname, '../src/seed.js')], { env: { ...process.env, ...env }, encoding: 'utf8' });
  const noPassword = run({ DEMO_PASSWORD: '' });
  assert.equal(noPassword.status, 1);
  assert.match(noPassword.stderr, /DEMO_PASSWORD тохируулаагүй/);
  const prod = run({ NODE_ENV: 'production' });
  assert.equal(prod.status, 1);
  assert.match(prod.stderr, /production орчинд ажиллахгүй/);
});

test('сервер production-д mock горимтой асахгүй', () => {
  assert.match(configError({ JWT_SECRET: 'x', NODE_ENV: 'production' }), /mock/);
  assert.match(configError({ JWT_SECRET: 'x', SMS_MODE: 'live' }), /SMS_MODE/);
  assert.match(configError({}), /JWT_SECRET/);
  assert.equal(configError({ JWT_SECRET: 'x' }), null);
  const r = spawnSync(process.execPath, [path.join(__dirname, '../src/index.js')], { env: { ...process.env, NODE_ENV: 'production' }, encoding: 'utf8', timeout: 20000 });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /mock/);
});
