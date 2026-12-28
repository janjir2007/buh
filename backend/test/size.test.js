// Том тэмцээн (1024 бөх): нийтийн хариу жижиг, батлаагүй оноолт хаана ч гарахгүй
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { Op } = require('sequelize');
const h = require('./helpers');
const bracket = require('../src/services/bracket');
const { db, api } = h;

let t;
let staff;
const get = async (url) => {
  const r = await api('GET', url);
  assert.equal(r.status, 200, `${url}: ${JSON.stringify(r.body).slice(0, 200)}`);
  return r.body;
};
const bytes = (body) => Buffer.byteLength(JSON.stringify(body));
const matches = (round) => db.Match.findAll({ where: { tournamentId: t.id, round }, order: [['position', 'ASC']] });

test.before(async () => {
  await h.setup();
  const title = await db.Title.create({ name: 'Аймгийн начин', level: 'aimag', order: 3 });
  const list = await db.Wrestler.bulkCreate(Array.from({ length: 1024 }, (_, i) => ({
    name: `Б.Мөнхбаярсайхан${i}`, aimag: 'Баян-Өлгий', titleId: title.id, photo: `wrestler-photo-0123456789abcdef-${i}.jpg`,
  })));
  await db.PointEntry.bulkCreate(list.map((w, i) => ({ wrestlerId: w.id, date: h.today(), points: i === 973 ? 975 : i + 1, source: 'import' })));
  ({ t } = await h.tournament({ size: 1024 }));
  await db.Entry.bulkCreate(list.map((w) => ({ tournamentId: t.id, wrestlerId: w.id, status: 'approved' })));
  await h.begin(t.id);
  const rows = await matches(1);
  for (const m of rows.slice(0, 6)) await bracket.setResult(m.id, m.redId);
  for (const m of rows.slice(20, 28)) await bracket.startMatch(m.id);
  staff = (await h.adminRow('staff')).username;
  staff = (await api('POST', '/api/admin/login', { body: { username: staff, password: 'test-password-1' } })).body.token;
});
test.after(h.teardown);

test('1024 бөх: home 15 KB-аас бага, зөвхөн одоо, дараагийн 3, сүүлийн 3', async () => {
  const home = await get('/api/app/home');
  assert.ok(bytes(home) < 15 * 1024, `${bytes(home)} байт`);
  assert.deepEqual(home.live.live.map((m) => m.position), [21, 22, 23, 24, 25, 26, 27, 28]);
  assert.deepEqual(home.live.next.map((m) => m.position), [7, 8, 9]);
  assert.deepEqual(home.live.lastResults.map((m) => m.position), [6, 5, 4]);
  assert.deepEqual(home.live.counts, { round: 1, total: 512, done: 6, live: 8, pending: 498 });
  assert.deepEqual([home.live.wrestlers, home.live.remaining, home.live.totalRounds], [1024, 1018, 10]);
  assert.equal(home.live.round, undefined);
});

test('home чансааны эхний 3-т зориулж бүх бөхийг ачаалахгүй', async () => {
  let rows = 0;
  db.Wrestler.addHook('afterFind', 'count', (found) => { rows += Array.isArray(found) ? found.length : 0; });
  const home = await get('/api/app/home');
  db.Wrestler.removeHook('afterFind', 'count');
  assert.ok(rows <= 3, `${rows} бөх`);
  assert.deepEqual(home.ranking.top, (await get('/api/app/ranking?limit=3')).items);
});

test('чансаа хуудсаар: тэнцсэн байр хуудасны зааг дээр ч зөв, хэн ч давхардахгүй, орхигдохгүй', async () => {
  const all = [];
  let pages = 1;
  for (let page = 1; page <= pages; page++) {
    const r = await get(`/api/app/ranking?limit=50&page=${page}`);
    pages = r.pages;
    assert.deepEqual([r.total, r.page, r.limit, r.year], [1024, page, 50, Number(h.today().slice(0, 4))]);
    assert.ok(bytes(r) < 20 * 1024, `${bytes(r)} байт`);
    all.push(...r.items);
  }
  assert.equal(pages, 21);
  assert.equal(new Set(all.map((x) => x.wrestler.id)).size, 1024);
  assert.deepEqual(Object.keys(all[0]).sort(), ['rank', 'total', 'wrestler']);
  // 50, 51 дэх мөр тэнцсэн: 50, 50, 52
  assert.deepEqual(all.slice(48, 52).map((x) => [x.rank, x.total]), [[49, 976], [50, 975], [50, 975], [52, 973]]);
  for (const [i, x] of all.entries()) assert.equal(x.rank, all.findIndex((y) => y.total === x.total) + 1, `${i}`);
  assert.deepEqual((await get('/api/app/ranking?limit=50&page=22')).items, []);
  assert.equal((await api('GET', '/api/app/ranking?page=0')).status, 400);
  const uls = await get('/api/app/ranking?level=uls');
  assert.deepEqual([uls.total, uls.items], [0, []]);
});

test('онооны түүх: нэг бөхийнх, зөвхөн асуухад', async () => {
  const [top] = (await get('/api/app/ranking?limit=1')).items;
  const year = Number(h.today().slice(0, 4));
  await db.PointEntry.create({ wrestlerId: top.wrestler.id, date: `${year - 1}-06-01`, points: 7, source: 'import' });
  const now = await get(`/api/app/wrestlers/${top.wrestler.id}/points`);
  assert.deepEqual(now, { year, items: [{ date: h.today(), points: 1024, tournament: null }] });
  const old = await get(`/api/app/wrestlers/${top.wrestler.id}/points?year=${year - 1}`);
  assert.deepEqual([old.year, old.items.map((x) => x.points)], [year - 1, [7]]);
  assert.equal((await api('GET', '/api/app/wrestlers/999999/points')).status, 404);
  assert.equal((await api('GET', `/api/app/wrestlers/${top.wrestler.id}/points?year=x`)).status, 400);
});

test('тэмцээний хуудас: тойм + нэг даваа', async () => {
  const body = await get(`/api/app/tournaments/${t.id}`);
  assert.deepEqual(body.rounds, [{ round: 1, total: 512, done: 6 }]);
  assert.deepEqual([body.round.round, body.round.matches.length], [1, 512]);
  assert.deepEqual([body.next.length, body.lastResults.length, body.counts.pending], [3, 3, 498]);
  for (const bad of ['0', 'x', '1.5', '-1']) assert.equal((await api('GET', `/api/app/tournaments/${t.id}?round=${bad}`)).status, 400, bad);
  assert.equal((await api('GET', `/api/app/tournaments/${t.id}?round=2`)).status, 404);
});

test('gzip: шахсан хариу хэд дахин бага, шахалт дэмжихгүй бол энгийнээр', async () => {
  const raw = (encoding) => new Promise((resolve, reject) => {
    http.get(`${h.base()}/api/app/tournaments/${t.id}`, { headers: { 'Accept-Encoding': encoding } }, (res) => {
      let size = 0;
      res.on('data', (c) => { size += c.length; }).on('end', () => resolve({ size, encoding: res.headers['content-encoding'] }));
    }).on('error', reject);
  });
  const [zip, plain] = [await raw('gzip'), await raw('identity')];
  assert.deepEqual([zip.encoding, plain.encoding], ['gzip', undefined]);
  assert.ok(zip.size * 5 < plain.size, `${zip.size} / ${plain.size}`);
});

test('админы шинэчлэлт: барилдаан бүр нэг л удаа явна', async () => {
  const { body } = await api('GET', `/api/admin/tournaments/${t.id}?round=current`, { token: staff });
  assert.equal(body.rounds[0].matches.length, 512);
  assert.deepEqual([body.live, body.next], [undefined, undefined]);
});

test('батлаагүй оноолт нийтэд хэзээ ч гарахгүй', async () => {
  await db.Match.update({ status: 'done', winnerId: db.sequelize.col('red_id') }, { where: { tournamentId: t.id, round: 1, position: { [Op.gt]: 28 } } });
  for (const m of await matches(1)) if (m.status !== 'done') await bracket.setResult(m.id, m.redId);
  const drawn = await matches(2);
  assert.equal(drawn.length, 256);
  const pairs = new Set(drawn.map((m) => `${m.redId}:${m.blueId}`));
  const hidden = async () => {
    const home = await get('/api/app/home');
    const body = await get(`/api/app/tournaments/${t.id}`);
    assert.equal((await api('GET', `/api/app/tournaments/${t.id}?round=2`)).status, 404);
    for (const r of [home.live, body]) {
      assert.deepEqual([r.currentRound, r.roundConfirmed, r.live.length, r.next.length, r.lastResults.length], [2, false, 0, 0, 3]);
      assert.deepEqual(r.counts, { round: 1, total: 512, done: 512, live: 0, pending: 0 });
    }
    assert.deepEqual([body.rounds.length, body.round.round], [1, 1]);
    for (const m of [...body.round.matches, ...body.lastResults, ...home.live.lastResults]) assert.ok(!pairs.has(`${m.red.id}:${m.blue?.id}`));
  };
  await hidden();
  await bracket.confirmRound(t.id);
  let body = await get(`/api/app/tournaments/${t.id}`);
  assert.deepEqual([body.round.round, body.round.matches.length, body.next.length], [2, 256, 3]);
  body = await get(`/api/app/tournaments/${t.id}?round=1`);
  assert.deepEqual([body.round.round, body.round.matches.length, body.counts.round, body.rounds.length], [1, 512, 2, 2]);
  await bracket.unconfirmRound(t.id);
  await hidden();
});

test('финал: ялагч шууд гарна, буцаавал алга болно, дууссан өдрөө нүүрэнд үлдэнэ', async () => {
  await db.Tournament.update({ status: 'cancelled' }, { where: { id: t.id } });
  const { t: cup } = await h.tournament({ n: 2 });
  await h.begin(cup.id);
  const [final] = await db.Match.findAll({ where: { tournamentId: cup.id } });
  const live = async () => (await get('/api/app/home')).live;
  assert.equal((await live()).finalWinner, null);
  await bracket.setResult(final.id, final.blueId);
  assert.equal((await live()).finalWinner.id, final.blueId);
  const page = await get(`/api/app/tournaments/${cup.id}`);
  assert.equal(page.finalWinner.id, final.blueId);
  assert.ok(Math.abs(Date.parse(page.serverTime) - Date.now()) < 5000);
  await bracket.undoResult(final.id);
  assert.equal((await live()).finalWinner, null);
  await bracket.setResult(final.id, final.redId);
  await bracket.finish(cup.id);
  let home = await get('/api/app/home');
  assert.deepEqual([home.state, home.live.id, home.live.status, home.live.finalWinner.id, home.live.live], ['live', cup.id, 'finished', final.redId, []]);
  // Маргааш нь энгийн нүүр
  h.at(Date.now() + 86400000);
  home = await get('/api/app/home');
  h.realTime();
  assert.deepEqual([home.state, home.live, home.lastChampion.wrestler.id], ['quiet', null, final.redId]);
});
