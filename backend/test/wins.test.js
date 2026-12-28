// Дагасан бөхийн өнөөдрийн ялалтууд: апп "Яллаа!" дэлгэцийг эндээс гаргана
const test = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');
const bracket = require('../src/services/bracket');
const migrate = require('../src/migrate');
const { db, api } = h;

test.before(h.setup);
test.after(h.teardown);
test.afterEach(h.realTime);

async function fan() {
  const phone = h.nextPhone();
  await api('POST', '/api/app/auth/register/code', { body: { phone } });
  return (await api('POST', '/api/app/auth/register', { body: { name: 'Үзэгч', phone, password: 'password-1', code: '1234' } })).body.token;
}
const follow = (token, w) => api('PUT', `/api/app/me/follows/${w.id}`, { token });
const wins = async (token) => (await api('GET', '/api/app/me/follows', { token })).body.map((f) => f.wins.map(({ matchId, round, final }) => ({ matchId, round, final })));
const pending = (t, round) => db.Match.findAll({ where: { tournamentId: t.id, round, status: 'pending' }, order: [['position', 'ASC']] });

test('ялалт бүр барилдааны дугаартай; буцаахад алга болно; финал тэмдэгтэй; дууссан өдөртөө үлдэнэ, маргааш нь алга', async () => {
  const { t } = await h.tournament({ n: 4 });
  await h.begin(t.id);
  const token = await fan();
  const [a, b] = await pending(t, 1);
  const hero = await db.Wrestler.findByPk(a.redId);
  await follow(token, hero);
  assert.deepEqual(await wins(token), [[]]);

  await bracket.setResult(a.id, hero.id);
  assert.deepEqual(await wins(token), [[{ matchId: a.id, round: 1, final: false }]]);
  await bracket.undoResult(a.id);
  assert.deepEqual(await wins(token), [[]]);
  await bracket.setResult(a.id, hero.id);
  await bracket.setResult(b.id, b.redId);

  await t.reload();
  await t.update({ confirmedRound: 2 });
  const [last] = await pending(t, 2);
  await bracket.setResult(last.id, hero.id);
  const all = [{ matchId: a.id, round: 1, final: false }, { matchId: last.id, round: 2, final: true }];
  assert.deepEqual(await wins(token), [all]);
  await bracket.finish(t.id);
  assert.deepEqual(await wins(token), [all]);
  const [f] = (await api('GET', '/api/app/me/follows', { token })).body;
  assert.equal(f.now, null);
  assert.ok(Date.parse(f.wins[1].finishedAt) >= Date.parse(f.wins[0].finishedAt));

  h.at(new Date(Date.now() + 24 * 3600e3).toISOString());
  assert.deepEqual(await wins(token), [[]]);
});

test('финалд ялсан нь тэмцээнийг дуусгах хүртэл "champion": дагасан жагсаалт, бөхийн хуудас; буцаавал дахин финалдаа', async () => {
  const { t } = await h.tournament({ n: 8 });
  await h.begin(t.id);
  const token = await fan();
  const [{ redId: id }] = await pending(t, 1);
  await follow(token, { id });
  const now = async () => {
    const [f] = (await api('GET', '/api/app/me/follows', { token })).body;
    const page = (await api('GET', `/api/app/wrestlers/${id}`)).body;
    assert.deepEqual(page.now, f.now);
    return f.now && [f.now.state, f.now.round, f.now.wins];
  };
  let last;
  for (const round of [1, 2, 3]) {
    const list = await pending(t, round);
    for (const m of list) await bracket.setResult(m.id, m.blueId === id ? id : m.redId);
    last = list[0];
    // Хагас финалын дараа: финал нь ганц барилдаантай ч тэнд хараахан ялаагүй
    if (round < 3) {
      assert.deepEqual(await now(), ['advanced', round + 1, round]);
      await bracket.confirmRound(t.id);
    }
  }
  assert.deepEqual(await now(), ['champion', 3, 3]);
  await follow(token, { id: last.redId === id ? last.blueId : last.redId });
  assert.deepEqual((await api('GET', '/api/app/me/follows', { token })).body.map((f) => f.now.state), ['champion', 'out']);
  await bracket.undoResult(last.id);
  assert.deepEqual(await now(), ['live', 3, 2]);
  await bracket.setResult(last.id, id);
  await bracket.finish(t.id);
  assert.equal(await now(), null);
});

test('чөлөөтэй давсан нь ялалт биш', async () => {
  const { t, list } = await h.tournament({ n: 3 });
  await h.begin(t.id);
  const token = await fan();
  for (const w of list) await follow(token, w);
  assert.equal(await db.Match.count({ where: { tournamentId: t.id, bye: true, status: 'done' } }), 1);
  assert.deepEqual(await wins(token), [[], [], []]);
});

test('migrate: хуучин санд matches.winner_id индекс нэмнэ, дахин ажиллуулахад алдаагүй', async () => {
  const indexes = async () => (await db.sequelize.query("SELECT indexdef FROM pg_indexes WHERE tablename = 'matches' AND indexname = 'matches_winner_idx'"))[0];
  await db.sequelize.query('DROP INDEX IF EXISTS matches_winner_idx');
  assert.equal((await indexes()).length, 0);
  await migrate();
  await migrate();
  const [index, ...rest] = await indexes();
  assert.match(index?.indexdef ?? '', /\(winner_id\)/);
  assert.equal(rest.length, 0);
});

test('"Өнөөдөр N дэх" эсвэл "Энэ тэмцээнд N дэх": бүгд өнөөдрийнх эсэх, хэд дэхийг сервер хэлнэ', async () => {
  const seen = async (token) => {
    const [f] = (await api('GET', '/api/app/me/follows', { token })).body;
    return { now: f.now && [f.now.wins, f.now.onlyToday], wins: f.wins.map((w) => [w.count, w.onlyToday]) };
  };
  const win = async (t, id) => {
    await t.reload();
    for (const m of await pending(t, t.currentRound)) await bracket.setResult(m.id, m.blueId === id ? id : m.redId);
    await t.reload();
    if (t.currentRound > t.confirmedRound) await bracket.confirmRound(t.id);
  };
  h.at('2026-07-11T04:00:00Z');
  const { t, list } = await h.tournament({ n: 8 });
  await h.begin(t.id);
  const hero = list[0];
  const token = await fan();
  await follow(token, hero);
  await win(t, hero.id);
  await win(t, hero.id);
  assert.deepEqual(await seen(token), { now: [2, true], wins: [[1, true], [2, true]] });
  // Шөнө: өчигдрийнх боллоо, хэн ялсан нь хэвээр
  h.at('2026-07-11T16:01:00Z');
  assert.deepEqual(await seen(token), { now: [2, false], wins: [[1, false], [2, false]] });
  h.at('2026-07-12T04:00:00Z');
  await win(t, hero.id);
  assert.deepEqual(await seen(token), { now: [3, false], wins: [[1, false], [2, false], [3, false]] });
  await bracket.finish(t.id);
  // Тэр өдөр өөр тэмцээнд: тэр тэмцээний ялалт бүгд өнөөдрийнх тул өнөөдрийн хэд дэх
  h.at('2026-07-12T06:00:00Z');
  const { t: b } = await h.tournament({ n: 1 });
  await db.Entry.create({ tournamentId: b.id, wrestlerId: hero.id, status: 'approved' });
  await h.begin(b.id);
  await win(b, hero.id);
  assert.deepEqual((await seen(token)).wins.at(-1), [2, true]);
});
