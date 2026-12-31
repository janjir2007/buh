// npm run import:devjee: сүлжээнд хүрэхгүй. Алтан цомтой санд юу ч устгахгүйг шалгана.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');
const { main, clearPublic } = require('../src/importDevjee');
const demo = require('../src/altanDemo');
const sample = require('../src/data/altanSample');

const { db } = h;
const MODELS = ['Season', 'Team', 'TeamEntry', 'TeamMember', 'TeamCoach', 'Meeting', 'TeamBout', 'Wrestler', 'Title', 'PointRule', 'Tournament', 'Entry', 'PointEntry'];
const counts = async () => Object.fromEntries(await Promise.all(MODELS.map(async (n) => [n, await db[n].count()])));

before(h.setup);
after(h.teardown);

test('Алтан цомтой бол татахаас ч өмнө зогсоно, юу ч өөрчлөхгүй; демог устгасны дараа ажиллана', async (t) => {
  const { list } = await h.tournament({ n: 4 });
  await db.PointEntry.create({ wrestlerId: list[0].id, date: h.today(), points: 5, source: 'import' });
  await demo.create(sample());
  const all = await counts();
  assert.ok(all.TeamBout && all.TeamMember);
  const net = t.mock.method(global, 'fetch', async () => { throw new Error('сүлжээ'); });

  await assert.rejects(main(), /Алтан цомын 1 улирал.*altan-demo -- --remove/s);
  assert.equal(net.mock.callCount(), 0);
  // Татаж байх хооронд улирал үүссэн ч устгахын өмнө дахин шалгана
  await assert.rejects(clearPublic(), /Алтан цомын 1 улирал/);
  assert.deepEqual(await counts(), all);

  await demo.remove();
  // Улирал байхгүй: шалгалтыг давж, татах гэж оролдоно
  await assert.rejects(main(), /сүлжээ/);
  assert.ok(net.mock.callCount() > 0);
  await clearPublic();
  const empty = await counts();
  assert.deepEqual([empty.Wrestler, empty.Tournament, empty.Entry, empty.PointEntry], [0, 0, 0, 0]);
});

test('ноорог улирал ч хамгаална', async () => {
  const { s } = await h.season({ start: false });
  await assert.rejects(clearPublic(), /Алтан цомын 1 улирал/);
  assert.equal(await db.TeamMember.count({ where: { seasonId: s.id } }), 16);
});
