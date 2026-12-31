// npm run altan-demo: зохиомол өгөгдлөөр. Жинхэнэ файлыг энд уншихгүй, нэрийг нь бичихгүй.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { execFile } = require('node:child_process');
const path = require('node:path');
const h = require('./helpers');
const demo = require('../src/altanDemo');
const sample = require('../src/data/altanSample');

const { db } = h;
const TITLES = ['Улсын гарди', 'Даян аварга', 'Дархан аварга', 'Аймгийн хурц арслан', 'Улсын начин'];
const data = {
  season: { name: 'Зохиомол улирал', rounds: 7 },
  teams: ['A', 'B', 'C', 'D'].map((key, k) => ({
    key,
    name: `Зохиомол баг ${key}`,
    letters: 'ЗБ',
    subtitle: '',
    about: '',
    color: '#123456',
    companies: [],
    coaches: [{ name: `Дасгалжуулагч ${key}`, title: 'Улсын гарди', honored: false }],
    members: Array.from({ length: 8 }, (_, i) => ({ name: `Т.Зохиомол${k}${i}`, title: TITLES[i % 5], captain: i === 0 })),
  })),
  meetings: [{ round: 1, date: '2026-11-07', home: 'A', away: 'B', score: [8, 17] }, { round: 2, date: '2026-11-21', home: 'C', away: 'D', score: [21, 4] }],
};
const counts = async () => Object.fromEntries(await Promise.all(
  ['Season', 'Team', 'TeamEntry', 'TeamMember', 'TeamCoach', 'Meeting', 'TeamBout', 'Wrestler', 'Title'].map(async (n) => [n, await db[n].count()]),
));

before(async () => {
  await h.setup();
  for (const [i, name] of ['Аймгийн арслан', 'Улсын начин', 'Улсын гарьд', 'Улсын аварга'].entries()) {
    await db.Title.create({ name, level: name.startsWith('А') ? 'aimag' : 'uls', order: (i + 1) * 10 });
  }
});
after(h.teardown);

test('үүсгэх, давтах, устгах: зөвхөн өөрийнхөө үүсгэснийг', async () => {
  const start = await db.Title.findOne({ where: { name: 'Улсын начин' } });
  // Нэр, цол нь таарсан бөх байгаа: шинээр үүсгэхгүй, устгахгүй. Зөвхөн нэр нь таарсан нь өөр хүн.
  const same = await h.wrestler({ name: 'Т.Зохиомол04', titleId: start.id });
  await h.wrestler({ name: 'Т.Зохиомол00', titleId: start.id });
  const before = await counts();
  const made = await demo.create(data);
  assert.deepEqual([made.teams, made.wrestlers, made.titles, made.meetings], [4, 31, 3, 2]);
  const full = await counts();
  assert.deepEqual([full.Team, full.Meeting, full.TeamBout, full.Title, full.TeamMember], [4, 4, 25, 7, 32]);
  assert.equal(await db.TeamMember.count({ where: { wrestlerId: same.id } }), 1);
  const order = Object.fromEntries((await db.Title.findAll()).map((t) => [t.name, t.order]));
  assert.ok(order['Аймгийн арслан'] < order['Аймгийн хурц арслан'] && order['Аймгийн хурц арслан'] < order['Улсын начин']);
  assert.ok(order['Улсын аварга'] < order['Даян аварга'] && order['Даян аварга'] < order['Дархан аварга']);

  const { body } = await h.api('GET', '/api/app/altan');
  assert.deepEqual([body.live.length, body.live[0].homeScore, body.live[0].awayScore, body.next.length, body.table.length], [1, 9, 6, 1, 4]);
  const page = (await h.api('GET', `/api/app/altan/meetings/${made.liveId}`)).body;
  assert.deepEqual([page.boutsLive.length, page.boutRound, page.doneBouts], [1, 4, 15]);

  assert.equal((await demo.create(data)).existing, true);
  assert.deepEqual(await counts(), full);

  // Өөр газар ашигласан бөх, түүний цол үлдэнэ
  const used = await db.Wrestler.findOne({ where: { name: 'Т.Зохиомол13' } });
  await db.PointEntry.create({ wrestlerId: used.id, date: h.today(), points: 5, source: 'import' });
  const gone = await demo.remove();
  assert.deepEqual(gone, { seasons: 1, teams: 4, wrestlers: 30, titles: 2, kept: 2 });
  assert.deepEqual(await counts(), { ...before, Wrestler: before.Wrestler + 1, Title: before.Title + 1 });
  assert.deepEqual(await demo.remove(), { seasons: 0, teams: 0, wrestlers: 0, titles: 0, kept: 0 });
});

test('--sample: reference/ уншихгүй; хүснэгт, өнгөрсөн дүн, дараагийн уулзалт, нэг явагдаж буй; давтах, устгах', async (t) => {
  const read = fs.readFileSync;
  t.mock.method(fs, 'readFileSync', (file, ...rest) => {
    assert.doesNotMatch(String(file), /altan-tsom-data/);
    return read(file, ...rest);
  });
  // Нэр, цол нь таарсан бөх байсан ч түүнийг жишээ багт оруулахгүй
  const title = (await db.Title.findOrCreate({ where: { name: 'Улсын заан' }, defaults: { level: 'uls', order: 55 } }))[0];
  const twin = await h.wrestler({ name: sample().teams[0].members[0].name, titleId: title.id });
  const before = await counts();
  const made = await demo.create(sample());
  assert.deepEqual([made.teams, made.wrestlers, made.meetings], [7, 56, 12]);
  assert.equal(await db.TeamMember.count({ where: { wrestlerId: twin.id } }), 0);
  const full = await counts();
  assert.deepEqual([full.Meeting - before.Meeting, full.TeamCoach - before.TeamCoach], [21, 14]);

  const { body } = await h.api('GET', '/api/app/altan');
  assert.deepEqual([body.table.length, body.live.length, body.next.length, body.results.length], [7, 1, 5, 3]);
  assert.deepEqual([body.live[0].homeScore, body.live[0].awayScore], [9, 6]);
  assert.equal(body.table.filter((r) => r.playoff).length, 4, 'шигшээд гарах 4 баг тодорхой');
  assert.ok(body.next.every((m) => new Date(m.startsAt) > new Date()));
  assert.ok(body.results.every((m) => m.date < h.today()));
  const page = (await h.api('GET', `/api/app/altan/meetings/${made.liveId}`)).body;
  assert.deepEqual([page.boutsLive.length, page.doneBouts], [1, 15]);
  const team = (await h.api('GET', `/api/app/altan/teams/${body.table[0].team.id}`)).body;
  assert.deepEqual([team.members.length, team.coaches.length], [8, 2]);

  assert.equal((await demo.create(sample())).existing, true);
  assert.deepEqual(await counts(), full);
  const gone = await demo.remove();
  assert.deepEqual([gone.seasons, gone.teams, gone.wrestlers, gone.kept], [1, 7, 56, 0]);
  assert.deepEqual(await counts(), before);
});

test('--sample: хоёр баг нэг л удаа таарна, нэр давхардахгүй', () => {
  const { teams, meetings, live, upcoming } = sample();
  const all = [...meetings, live, ...upcoming];
  assert.equal(new Set(all.map((m) => [m.home, m.away].sort().join())).size, 21);
  for (let r = 1; r <= 7; r++) assert.equal(new Set(all.filter((m) => m.round === r).flatMap((m) => [m.home, m.away])).size, 6);
  const names = teams.flatMap((x) => [x.name, ...x.members.map((m) => m.name), ...x.coaches.map((c) => c.name)]);
  assert.equal(new Set(names).size, names.length);
});

test('команд: --sample хоёр удаа, --remove; буруу сонголт, production', async () => {
  const before = await counts();
  const run = (args, env = {}) => new Promise((resolve) => {
    execFile(process.execPath, [path.join(__dirname, '../src/altanDemo.js'), ...args], { env: { ...process.env, ...env } }, (err, out, bad) => resolve({ code: err?.code ?? 0, text: out + bad }));
  });
  const production = await run(['--sample'], { NODE_ENV: 'production' });
  assert.equal(production.code, 1);
  assert.match(production.text, /Production/);
  assert.deepEqual([(await run(['--smaple'])).code, (await run(['--sample', '--remove'])).code], [1, 1]);
  assert.deepEqual(await counts(), before);
  assert.match((await run(['--sample'])).text, /демо бэлэн.*7 баг, 56 шинэ бөх/);
  assert.match((await run(['--sample'])).text, /аль хэдийн байна/);
  assert.match((await run(['--remove'])).text, /1 улирал, 7 баг, 56 бөх/);
  assert.deepEqual(await counts(), before);
});

test('өөр улирал явагдаж байвал хүрэхгүй, production-д ажиллахгүй', async () => {
  await h.season();
  const all = await counts();
  await assert.rejects(demo.create(data), /Өөр улирал/);
  assert.deepEqual(await counts(), all);
  process.env.NODE_ENV = 'production';
  try {
    await assert.rejects(demo.create(data), /Production/);
    await assert.rejects(demo.remove(), /Production/);
  } finally {
    process.env.NODE_ENV = 'test';
  }
});
