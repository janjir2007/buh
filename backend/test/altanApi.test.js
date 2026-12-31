// Алтан цомын API: нийтийн 3 хариу, админы эрх. Бүх нэр зохиомол.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');
const altan = require('../src/services/altan');

const { db, api } = h;
const SECRET = /"(phone|userId|user_id|user|passwordHash|tokenVersion|birthDate|weight)"/;
let owner;
let staff;
const login = async (role) => (await api('POST', '/api/admin/login', { body: { username: (await h.adminRow(role)).username, password: 'test-password-1' } })).body.token;
const get = async (url) => {
  const r = await api('GET', `/api/app/altan${url}`);
  assert.equal(r.status, 200, `${url}: ${JSON.stringify(r.body).slice(0, 200)}`);
  assert.doesNotMatch(JSON.stringify(r.body), SECRET, url);
  return r.body;
};
const call = async (status, method, url, body, token = staff) => {
  const r = await api(method, `/api/admin/altan${url}`, { token, body });
  assert.equal(r.status, status, `${method} ${url}: ${JSON.stringify(r.body).slice(0, 300)}`);
  return r.body;
};

before(async () => {
  await h.setup();
  [owner, staff] = [await login('owner'), await login('staff')];
});
after(h.teardown);

test('улирал байхгүй, эсвэл зөвхөн ноорог: алдаа биш, season: null', async () => {
  const empty = async () => {
    const { serverTime, ...body } = await get('');
    assert.ok(serverTime);
    assert.deepEqual(body, { season: null, live: [], table: [], next: [], results: [] });
  };
  await empty();
  const { s, entries: [a, b] } = await h.season({ start: false });
  await empty();
  const m = await altan.createMeeting(s.id, { stage: 'league', round: 1, homeId: a.id, awayId: b.id, date: h.today(), time: '14:00', location: 'Т' });
  for (const url of [`teams/${a.teamId}`, `meetings/${m.id}`, 'teams/x', 'meetings/999999']) assert.equal((await api('GET', `/api/app/altan/${url}`)).status, 404, url);
});

test('эрх: нэвтрээгүй 401; улирал, дахин нээх зөвхөн эзэмшигч', async () => {
  for (const [method, url] of [['GET', '/seasons'], ['POST', '/meetings/1/score'], ['POST', '/bouts/1/result']]) {
    assert.equal((await api(method, `/api/admin/altan${url}`)).status, 401);
  }
  for (const [method, url] of [['POST', '/seasons'], ['PUT', '/seasons/1'], ['POST', '/seasons/1/start'], ['POST', '/seasons/1/finish'], ['DELETE', '/seasons/1'], ['POST', '/meetings/1/reopen']]) {
    await call(403, method, url, {});
  }
});

test('админаар эхнээс нь: улирал, баг, уулзалт, орлуулга, буцаалт, дуусгах; апп-ын 3 хариу', async () => {
  const s = await call(201, 'POST', '/seasons', { name: 'Тест улирал', rounds: 7 }, owner);
  assert.deepEqual([s.lineupSize, s.squadSize, s.playoffTeams, s.totalBouts, s.winningScore], [5, 8, 4, 25, 13]);
  const teamBody = (name, letters) => ({ name, letters, color: '#a1b2c3', companies: [{ name: 'Зохиомол ХХК', since: 1999 }, { name: 'Онгүй ХХК' }] });
  await call(400, 'POST', `/seasons/${s.id}/teams`, { ...teamBody('Муу', 'АБ'), color: 'red' });
  await call(400, 'POST', `/seasons/${s.id}/teams`, { ...teamBody('Муу', 'АБВ') });
  const a = await call(201, 'POST', `/seasons/${s.id}/teams`, { ...teamBody('Урт нэртэй баг', 'ур'), shortName: 'Урт' });
  const b = await call(201, 'POST', `/seasons/${s.id}/teams`, teamBody('Хоёр', 'ХО'));
  await call(409, 'POST', `/seasons/${s.id}/teams`, teamBody('Хоёр', 'ХО'));
  assert.deepEqual([a.team.letters, a.team.color, a.team.companies], ['УР', '#A1B2C3', [{ name: 'Зохиомол ХХК', since: 1999 }, { name: 'Онгүй ХХК', since: null }]]);

  const user = await db.User.create({ name: 'Нууц хэрэглэгч', phone: '99887766' });
  const [home, away] = [await h.wrestlers(8), await h.wrestlers(8)].map((l) => l.map((w) => w.id));
  await db.Wrestler.update({ userId: user.id }, { where: { id: home[0] } });
  await call(200, 'PUT', `/entries/${a.id}/members`, { wrestlerIds: home, captainId: home[0], seen: [] });
  await call(409, 'PUT', `/entries/${a.id}/members`, { wrestlerIds: home, captainId: home[1], seen: [] });
  await call(200, 'PUT', `/entries/${b.id}/members`, { wrestlerIds: away, captainId: away[0] });
  const withCoach = await call(201, 'POST', `/entries/${a.id}/coaches`, { name: 'Дасгалжуулагч Нэг', title: 'Улсын начин', honored: true });
  await call(201, 'POST', `/entries/${a.id}/coaches`, { name: 'Дасгалжуулагч Хоёр' });
  await call(409, 'POST', `/entries/${a.id}/coaches`, { name: 'Дасгалжуулагч Гурав' });
  const photo = await api('POST', `/api/admin/altan/coaches/${withCoach.coachId}/photo`, { token: staff, file: { buffer: h.JPG } });
  assert.match(photo.body.coaches[0].photo, /^\/uploads\//);
  const logo = await api('POST', `/api/admin/altan/teams/${a.team.id}/logo`, { token: staff, file: { buffer: h.JPG } });
  assert.match(logo.body.logo, /^\/uploads\//);
  assert.equal((await api('GET', logo.body.logo)).status, 200);
  assert.equal((await api('POST', `/api/admin/altan/teams/${a.team.id}/logo`, { token: staff, file: { buffer: Buffer.from('текст') } })).status, 400);
  await call(200, 'DELETE', `/teams/${a.team.id}/logo`);
  assert.equal((await api('GET', logo.body.logo)).status, 404);

  await call(200, 'POST', `/seasons/${s.id}/start`, {}, owner);
  const at = { stage: 'league', homeId: a.id, awayId: b.id, location: 'Танхим', time: '00:00' };
  const m = await call(201, 'POST', `/seasons/${s.id}/meetings`, { ...at, round: 1, date: h.today() });
  const next = await call(201, 'POST', `/seasons/${s.id}/meetings`, { ...at, round: 2, date: h.addDays(h.today(), 9), time: '14:00' });
  const old = await call(201, 'POST', `/seasons/${s.id}/meetings`, { ...at, round: 3, date: h.addDays(h.today(), -9) });
  await call(409, 'POST', `/meetings/${old.id}/score`, { homeScore: 4, awayScore: 21 }); // seenNo заавал
  await call(400, 'POST', `/meetings/${old.id}/score`, { homeScore: 4, awayScore: 20, seenNo: null });
  await call(200, 'POST', `/meetings/${old.id}/score`, { homeScore: 4, awayScore: 21, seenNo: null });

  const drawn = await call(200, 'PUT', `/meetings/${m.id}/lineup`, { home: home.slice(0, 5), away: away.slice(0, 5) });
  assert.deepEqual([drawn.bouts.length, drawn.hasLineup, drawn.homeSquad.length], [25, true, 8]);
  // Эхлээгүй бүрэлдэхүүн нийтэд нууц
  let page = await get(`/meetings/${m.id}`);
  assert.deepEqual([page.status, page.homeWrestlers, page.boutsLive, page.boutRound], ['scheduled', [], [], null]);
  await call(200, 'POST', `/meetings/${m.id}/start`);
  let state = await call(200, 'POST', `/bouts/${drawn.bouts[0].id}/start`);
  assert.deepEqual([state.substituteRound, state.canUndo], [2, false]);
  page = await get(`/meetings/${m.id}`);
  assert.deepEqual([page.boutsLive.length, page.homeWrestlers.length, page.homeScore, page.winnerTeamId, page.winningScore], [1, 5, 0, null, 13]);

  const result = (x, side = 'home') => ({ winnerId: x[side].id, homeId: x.homeId, awayId: x.awayId, undoNo: x.undoNo });
  const [first] = state.bouts;
  await call(200, 'POST', `/bouts/${first.id}/result`, result(first));
  await call(409, 'POST', `/bouts/${first.id}/result`, result(first));
  const check = await call(200, 'GET', `/bouts/${first.id}`);
  assert.deepEqual([check.bout.winnerId, check.resultBy, check.meetingStatus], [home[0], 'Тест staff', 'live']);
  await call(200, 'POST', `/bouts/${first.id}/undo`);
  await call(409, 'POST', `/bouts/${first.id}/result`, result(first)); // undoNo хуучирсан
  state = await call(200, 'POST', `/meetings/${m.id}/substitute`, { side: 'home', outId: home[0], inId: home[6], round: 2 });
  for (const x of state.bouts.slice(0, 13)) state = await call(200, 'POST', `/bouts/${x.id}/result`, result(x));
  const top = await get('');
  assert.deepEqual(top.live.map((x) => [x.id, x.homeScore, x.awayScore, x.winnerTeamId, x.home.shortName, x.away.shortName]), [[m.id, 13, 0, a.team.id, 'Урт', 'Хоёр']]);
  assert.deepEqual(top.next.map((x) => x.id), [next.id]);
  assert.deepEqual(top.results.map(({ home: x, away: y, ...x3 }) => [x3, x.shortName, y.shortName]), [[
    { id: old.id, stage: 'league', round: 3, date: h.addDays(h.today(), -9), homeScore: 4, awayScore: 21, winnerTeamId: b.team.id }, 'Урт', 'Хоёр',
  ]]);
  assert.deepEqual(top.table.map((r) => [r.team.id, r.rank, r.wins]), [[b.team.id, 1, 1], [a.team.id, 2, 0]]);
  await call(409, 'POST', `/meetings/${m.id}/finish`);
  for (const x of state.bouts.slice(13)) state = await call(200, 'POST', `/bouts/${x.id}/result`, result(x, 'away'));
  assert.equal(state.allDone, true);
  await call(200, 'POST', `/meetings/${m.id}/finish`);
  page = await get(`/meetings/${m.id}`);
  assert.deepEqual([page.status, page.homeScore, page.awayScore, page.doneBouts, page.lastResult.round], ['done', 13, 12, 25, 5]);
  assert.deepEqual([page.homeWrestlers.length, page.homeWrestlers.reduce((n, w) => n + w.wins, 0), page.homeWrestlers.find((w) => w.id === home[0])], [6, 13, { ...page.homeWrestlers.find((w) => w.id === home[0]), bouts: 1, wins: 1, active: false }]);

  assert.deepEqual((await get('')).results.map((x) => [x.id, x.homeScore, x.awayScore, x.winnerTeamId]), [[m.id, 13, 12, a.team.id], [old.id, 4, 21, b.team.id]]);

  const team = await get(`/teams/${a.team.id}`);
  assert.deepEqual(team.results.map((r) => [r.id, r.score, r.opponentScore, r.won, r.date]), [[old.id, 4, 21, false, h.addDays(h.today(), -9)], [m.id, 13, 12, true, h.today()]]);
  assert.deepEqual([team.next.id, team.live, team.standing.wins, team.standing.losses, team.members[0].captain, team.coaches.length], [next.id, null, 1, 1, true, 2]);

  await call(200, 'POST', `/meetings/${m.id}/reopen`, {}, owner);
  const reopened = await get('');
  assert.deepEqual([reopened.table.map((r) => r.played), reopened.results.map((x) => x.id)], [[1, 1], [old.id]]);
  assert.deepEqual((await get(`/teams/${a.team.id}`)).results.map((r) => r.id), [old.id]);
  await call(200, 'POST', `/meetings/${m.id}/finish`);
  // Багтай, барилдсан бөхийг бөхчүүдээс устгахгүй
  assert.equal((await api('DELETE', `/api/admin/wrestlers/${home[0]}`, { token: staff })).status, 409);
  // Утас нэвтэрсэн хэрэглэгчээс ч гарахгүй
  for (const url of ['', `/teams/${a.team.id}`, `/meetings/${m.id}`]) assert.ok(!JSON.stringify(await get(url)).includes('99887766'));

  // Дууссан улирал дараагийнх эхэлтэл харагдана
  await call(200, 'POST', `/meetings/${next.id}/cancel`);
  await call(200, 'POST', `/seasons/${s.id}/finish`, {}, owner);
  const done = await get('');
  assert.deepEqual([done.season.status, done.next, done.table.length, done.results.length], ['finished', [], 2, 2]);
});

// Одоогийн лиг 7 багтай. Энэ нь түүнээс 2 дахин том, бүгд урт нэр, логотой.
test('16 баг, зэрэг 6 уулзалт: хариу 15 KB-аас бага', async () => {
  const { s, entries } = await h.season({ count: 16, members: 5 });
  const long = 'Урт нэртэй зохиомол баг '.repeat(2);
  for (const [i, e] of entries.entries()) await db.Team.update({ name: `${long}${i}`, shortName: `Зохиомол баг ${i}`, logo: `/uploads/${'0'.repeat(36)}.jpg` }, { where: { id: e.teamId } });
  let id;
  for (let i = 0; i < 16; i += 2) {
    const make = (round, date) => altan.createMeeting(s.id, { stage: 'league', round, homeId: entries[i].id, awayId: entries[i + 1].id, date, time: '00:00', location: 'Бөхийн өргөө, Улаанбаатар' });
    const m = await make(1, h.today());
    await make(2, h.addDays(h.today(), 5));
    if (i >= 12) continue;
    await altan.saveLineup(m.id, { home: entries[i].ids, away: entries[i + 1].ids });
    await altan.startMeeting(m.id);
    id = m.id;
  }
  for (const b of await db.TeamBout.findAll({ where: { meetingId: id, round: 1 } })) await altan.startBout(b.id);
  // Сүүлийн 3 дүн, огноогоор шинэ нь эхэндээ (оруулсан дарааллаар биш), шигшээ ч орно
  const finished = [];
  for (const [ago, stage] of [[2, 'final'], [30, 'league'], [9, 'semifinal'], [4, 'third']]) {
    const m = await altan.createMeeting(s.id, { stage, round: stage === 'league' ? 3 : null, homeId: entries[0].id, awayId: entries[1].id, date: h.addDays(h.today(), -ago), time: '14:00', location: 'Т' });
    finished.push([ago, stage, m.id]);
    await altan.setScore(m.id, { homeScore: 10, awayScore: 15, seenNo: null });
  }
  const body = await get('');
  assert.deepEqual([body.live.length, body.table.length, body.next.length], [6, 16, 5]);
  assert.deepEqual(body.results.map((x) => [x.id, x.stage]), [0, 3, 2].map((i) => [finished[i][2], finished[i][1]]));
  for (const url of ['', `/teams/${entries[0].teamId}`, `/meetings/${id}`]) {
    const size = Buffer.byteLength(JSON.stringify(await get(url)));
    assert.ok(size < 15 * 1024, `${url}: ${size} байт`);
  }
  assert.equal((await get(`/meetings/${id}`)).boutsLive.length, 5);
});
