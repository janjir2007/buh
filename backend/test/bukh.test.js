// Бөхийн нүүр: "Би танхимд ирлээ" зөвхөн одоогийн барилдаанд; "Та яллаа", "хасагдсан" тэр өдрийн эцэс хүртэл
const { test, before, after, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');
const bracket = require('../src/services/bracket');

const { db, api } = h;
before(h.setup);
after(h.teardown);
afterEach(h.realTime);

async function linked(w) {
  const phone = h.nextPhone();
  await api('POST', '/api/app/auth/register/code', { body: { phone } });
  const { token, user } = (await api('POST', '/api/app/auth/register', { body: { name: 'Бөх', phone, password: 'password-1', code: '1234' } })).body;
  await w.update({ userId: user.id });
  return token;
}
const ready = (token, matchId, on = true) => api(on ? 'POST' : 'DELETE', '/api/app/bukh/ready', { token, body: { matchId } });
const home = async (token) => (await api('GET', '/api/app/bukh/home', { token })).body;
const current = (t) => db.Match.findAll({ where: { tournamentId: t.id, round: t.currentRound }, order: [['position', 'ASC']] });
const sideOf = (m, id) => (m.redId === id ? m.redReadyAt : m.blueReadyAt);

async function cup(n, fields) {
  const { t } = await h.tournament({ n, ...fields });
  await h.begin(t.id);
  await t.reload();
  const [m] = await current(t);
  const me = await db.Wrestler.findByPk(m.redId);
  return { t, m, me, token: await linked(me) };
}

test('"Ирлээ", Болих: дугааргүй 400, өөр хүний, байхгүй барилдаан 409', async () => {
  const { t, m, me, token } = await cup(4);
  const [, other] = await current(t);
  for (const on of [true, false]) {
    assert.equal((await api(on ? 'POST' : 'DELETE', '/api/app/bukh/ready', { token })).status, 400);
    assert.equal((await ready(token, other.id, on)).status, 409);
    assert.equal((await ready(token, 999999, on)).status, 409);
  }
  const ok = await ready(token, m.id);
  assert.deepEqual([ok.status, ok.body.matchId, Boolean(ok.body.readyAt)], [200, m.id, true]);
  assert.ok(sideOf(await m.reload(), me.id));
  assert.equal((await ready(token, m.id, false)).body.readyAt, null);
});

test('"Ирлээ", Болих: барилдаан эхэлсэн, эсвэл оноолтыг буцааж авсан бол 409, юу ч өөрчлөхгүй', async () => {
  const { t, m, me, token } = await cup(4);
  await ready(token, m.id);
  await bracket.unconfirmRound(t.id);
  for (const on of [true, false]) assert.equal((await ready(token, m.id, on)).status, 409);
  await bracket.confirmRound(t.id);
  await bracket.startMatch(m.id);
  const before = sideOf(await m.reload(), me.id);
  for (const on of [true, false]) assert.equal((await ready(token, m.id, on)).status, 409);
  assert.deepEqual(sideOf(await m.reload(), me.id), before);
});

test('хоцорсон "Ирлээ" дараагийн давааны барилдаанд тооцогдохгүй', async () => {
  const { t, m, me, token } = await cup(4);
  const [, b] = await current(t);
  await bracket.setResult(m.id, me.id);
  await bracket.setResult(b.id, b.redId);
  await t.reload();
  await bracket.confirmRound(t.id);
  const [final] = await current(t);
  for (const on of [true, false]) assert.equal((await ready(token, m.id, on)).status, 409);
  await final.reload();
  assert.deepEqual([final.redReadyAt, final.blueReadyAt], [null, null]);
  assert.equal((await ready(token, final.id)).status, 200);
});

// 2 бөхтэй тэмцээн: нэг барилдаан = финал
async function finished(at, win) {
  h.at(at);
  const c = await cup(2, { date: h.today() });
  await bracket.setResult(c.m.id, win ? c.me.id : c.m.blueId);
  const live = await home(c.token);
  await bracket.finish(c.t.id);
  return { ...c, live };
}

test('түрүүлсэн, хасагдсан нүүр тэмцээн дууссаны дараа УБ цагаар тэр өдрийн эцэс хүртэл', async () => {
  for (const win of [true, false]) {
    // УБ 21:00
    const { token, live, m } = await finished('2026-12-28T13:00:00Z', win);
    assert.equal(live.state, win ? 'won' : 'out');
    h.at('2026-12-28T15:59:00Z'); // УБ 23:59
    const same = await home(token);
    assert.deepEqual([same.state, same.champion, same.beatenToday.length], [win ? 'won' : 'out', win ? true : undefined, win ? 1 : 0]);
    assert.equal((await ready(token, m.id)).status, 409);
    h.at('2026-12-28T16:01:00Z'); // УБ маргааш 00:01
    assert.equal((await home(token)).state, 'normal');
  }
});

test('тэр өдөр өөр амьд тэмцээнтэй бол түүнийх нь; амьд хоёроос хараахан дуусаагүй барилдаантай нь эхэнд', async () => {
  const { me, token, t: first } = await finished('2026-12-28T04:00:00Z', false);
  assert.equal((await home(token)).tournament.id, first.id);
  const join = async (at) => {
    h.at(at);
    const { t } = await h.tournament({ n: 1, date: h.today() });
    await db.Entry.create({ tournamentId: t.id, wrestlerId: me.id, status: 'approved' });
    await h.begin(t.id);
    await t.reload();
    return t;
  };
  const second = await join('2026-12-28T06:00:00Z');
  let now = await home(token);
  assert.deepEqual([now.state, now.tournament.id], ['match_day', second.id]);
  const third = await join('2026-12-28T07:00:00Z');
  const [m] = await current(third);
  await bracket.setResult(m.id, m.redId === me.id ? m.blueId : m.redId);
  now = await home(token);
  assert.deepEqual([now.state, now.tournament.id], ['match_day', second.id]);
});

/* ---------- Хоёр өдрийн тэмцээн (Улсын наадам) ---------- */

const play = async (t, winners) => {
  await t.reload();
  for (const m of await current(t)) await bracket.setResult(m.id, winners.includes(m.blueId) ? m.blueId : m.redId);
  await t.reload();
};
const seen = ({ state, champion, beatenToday, onlyToday }) => ({ state, champion, wins: beatenToday?.length, onlyToday });

// 1-р өдөр 2 даваа, шөнө, 2-р өдөр 3-р даваа (финал). УБ цаг = Z + 8.
test('хоёр өдрийн тэмцээн: хасагдсан нь тэр өдөртөө, үлдсэн нь шөнөжин хэвээр; хоёр өдрийн ялалт бол "Өнөөдөр" биш', async () => {
  h.at('2026-07-11T04:00:00Z');
  const { t, m, me, token } = await cup(8, { date: '2026-07-11' });
  const loser = await db.Wrestler.findByPk(m.blueId);
  const lost = await linked(loser);
  await play(t, [me.id]);
  assert.deepEqual(seen(await home(lost)), { state: 'out', champion: undefined, wins: 0, onlyToday: true });
  await bracket.confirmRound(t.id);
  assert.deepEqual(seen(await home(token)), { state: 'match_day', champion: undefined, wins: 1, onlyToday: true });
  await play(t, [me.id]);
  const half = (await db.Match.findAll({ where: { tournamentId: t.id, round: 2 } })).find((x) => x.winnerId !== me.id);
  assert.deepEqual(seen(await home(token)), { state: 'won', champion: false, wins: 2, onlyToday: true });

  h.at('2026-07-11T15:59:00Z');
  assert.equal((await home(lost)).state, 'out');
  // Шөнө 00:01
  h.at('2026-07-11T16:01:00Z');
  assert.equal((await home(lost)).state, 'normal');
  assert.deepEqual(seen(await home(token)), { state: 'won', champion: false, wins: 2, onlyToday: false });
  await bracket.confirmRound(t.id);
  assert.deepEqual(seen(await home(token)), { state: 'match_day', champion: undefined, wins: 2, onlyToday: false });

  // 2-р өдөр
  h.at('2026-07-12T04:00:00Z');
  const [final] = await current(t);
  const other = await db.Wrestler.findByPk(final.redId === me.id ? final.blueId : final.redId);
  assert.ok(half);
  const second = await linked(other);
  await bracket.setResult(final.id, me.id);
  assert.deepEqual(seen(await home(token)), { state: 'won', champion: true, wins: 3, onlyToday: false });
  assert.deepEqual(seen(await home(second)), { state: 'out', champion: undefined, wins: 2, onlyToday: false });
  assert.equal((await home(lost)).state, 'normal');
  const page = (await api('GET', `/api/app/wrestlers/${me.id}`)).body;
  assert.deepEqual([page.beatenToday.length, page.onlyToday, page.lastDate], [3, false, '2026-07-12']);

  // Ажилтан тэмцээнийг хэзээ ч дуусгаагүй
  await t.reload();
  assert.equal(t.status, 'live');
  h.at('2026-07-12T16:01:00Z');
  for (const x of [token, second, lost]) assert.equal((await home(x)).state, 'normal');
  // Маргааш нь дуусгасан ч буцаж гарч ирэхгүй
  await bracket.finish(t.id);
  for (const x of [token, second]) assert.equal((await home(x)).state, 'normal');
});

test('хаягдсан тэмцээн дараагийнхыг нь халхлахгүй: үлдсэн тэмцээн нь өнөөдөр хасагдсанаас түрүүлнэ', async () => {
  h.at('2026-07-11T04:00:00Z');
  const { t, me, token } = await cup(4, { date: '2026-07-11' });
  await play(t, [me.id]);
  h.at('2026-07-12T04:00:00Z');
  const { t: b } = await h.tournament({ n: 1, date: '2026-07-12' });
  await db.Entry.create({ tournamentId: b.id, wrestlerId: me.id, status: 'approved' });
  await h.begin(b.id);
  await b.reload();
  assert.deepEqual([(await home(token)).state, (await home(token)).tournament.id], ['match_day', b.id]);
  const [m] = await current(b);
  await bracket.setResult(m.id, m.redId === me.id ? m.blueId : m.redId);
  assert.deepEqual([(await home(token)).state, (await home(token)).tournament.id], ['won', t.id]);
});

/* ---------- Тэмцээн, мэдээлэл, цол ---------- */

const { decide } = require('../src/services/requests');
const { transition } = require('../src/services/tournaments');
const req = (token) => (method, path, body, file) => api(method, `/api/app/bukh/${path}`, { token, body, file });
const open = async (fields = {}) => (await h.tournament({ status: 'registration', date: h.addDays(h.today(), 10), ...fields })).t;
const person = async (fields = {}) => {
  const w = await h.wrestler(fields);
  return { w, call: req(await linked(w)) };
};

test('зөвшөөрсөн бүртгэлээ оноолт хүртэл болино; дараа нь холбоонд хандана; хуучин төлөвөөр илгээвэл 409', async () => {
  const admin = await h.adminRow('staff');
  const { w, call } = await person();
  const t = await open();
  const mine = async () => (await call('GET', 'tournaments')).body.find((x) => x.id === t.id).entry;
  assert.equal((await call('POST', `tournaments/${t.id}/entry`)).body.canCancel, true);
  assert.deepEqual([(await mine()).status, (await mine()).canCancel], ['pending', true]);
  const entry = await db.Entry.findOne({ where: { tournamentId: t.id, wrestlerId: w.id } });
  await decide('entries', entry.id, { approve: true, admin });
  // Апп дээрээ "хүлээгдэж байна" гэж хараад дарсан: асуулгүй хасагдахгүй
  const old = await call('DELETE', `tournaments/${t.id}/entry`, { status: 'pending' });
  assert.equal(old.status, 409);
  assert.deepEqual([(await mine()).status, (await mine()).canCancel], ['approved', true]);
  assert.equal((await call('DELETE', `tournaments/${t.id}/entry`, { status: 'approved' })).status, 200);
  assert.equal(await mine(), null);
  assert.equal(await db.AuditLog.count({ where: { action: 'entry_cancel', entityId: t.id } }), 1);

  await db.Entry.bulkCreate([w, await h.wrestler()].map((x) => ({ tournamentId: t.id, wrestlerId: x.id, status: 'approved' })));
  await transition(t.id, 'close', admin);
  assert.equal((await call('GET', 'entries')).body[0].canCancel, true);
  await bracket.draw(t.id);
  assert.equal((await call('GET', 'entries')).body[0].canCancel, false);
  const late = await call('DELETE', `tournaments/${t.id}/entry`, { status: 'approved' });
  assert.deepEqual([late.status, late.body.message], [409, 'Оноолт хийгдсэн тул болих боломжгүй. Холбоонд хандана уу.']);
});

test('миний тэмцээн: тэмцээн бүрээс сүүлийн хүсэлт; дууссанаас зөвхөн орсон нь, ойрынх нь эхэнд', async () => {
  const { w, call } = await person();
  const [soon, later, done, never] = [
    await open({ date: h.addDays(h.today(), 3) }), await open(),
    await open({ status: 'finished', date: h.addDays(h.today(), -9) }), await open({ status: 'finished', date: h.addDays(h.today(), -5) }),
  ];
  const add = (t, status, reason = '') => db.Entry.create({ tournamentId: t.id, wrestlerId: w.id, status, reason });
  await add(later, 'rejected', 'Жин дутуу');
  await add(later, 'pending');
  await add(done, 'approved');
  await add(never, 'rejected', 'x');
  await add(soon, 'withdrawn', 'Эмчийн үзлэг');
  const rows = (await call('GET', 'entries')).body;
  assert.deepEqual(rows.map((e) => [e.tournament.id, e.status, e.reason]), [[soon.id, 'withdrawn', 'Эмчийн үзлэг'], [later.id, 'pending', ''], [done.id, 'approved', '']]);
  assert.equal(rows[2].canCancel, false);
});

test('нутаг: аймаг, сум хамт, бүгд эсвэл юу ч биш; татгалзсан нь шалтгаантай, дахин илгээхэд алга болно', async () => {
  const admin = await h.adminRow('staff');
  const { w, call } = await person({ aimag: 'Төв', sum: 'Зуунмод' });
  const send = (changes) => call('POST', 'profile-changes', { changes });
  assert.equal((await send([{ field: 'aimag', value: 'Увс' }, { field: 'sum', value: '' }])).status, 400);
  assert.equal((await send([])).status, 400);
  assert.equal((await send([{ field: 'sum', value: 'А' }, { field: 'sum', value: 'Б' }])).status, 400);
  assert.equal(await db.ProfileChange.count({ where: { wrestlerId: w.id } }), 0);
  const [a, b] = (await send([{ field: 'aimag', value: 'Увс' }, { field: 'sum', value: 'Тариалан' }])).body;
  let me = (await call('GET', 'profile')).body;
  assert.deepEqual([me.aimag, me.sum, me.pending.map((c) => c.newValue), me.rejected], ['Төв', 'Зуунмод', ['Увс', 'Тариалан'], []]);
  await decide('profiles', a.id, { approve: true, admin });
  await decide('profiles', b.id, { approve: false, reason: 'Баримтгүй', admin });
  me = (await call('GET', 'profile')).body;
  assert.deepEqual([me.aimag, me.sum, me.pending, me.rejected.map((c) => [c.field, c.newValue, c.reason])], ['Увс', 'Зуунмод', [], [['sum', 'Тариалан', 'Баримтгүй']]]);
  assert.equal((await call('POST', 'profile-changes', { field: 'sum', value: 'Тариалан' })).status, 201);
  me = (await call('GET', 'profile')).body;
  assert.deepEqual([me.pending.length, me.rejected], [1, []]);
  // Зэрэг хоёр дарсан ч нэг л хүсэлт
  const twice = await Promise.all([1, 2].map(() => call('POST', 'profile-changes', { field: 'weight', value: 120 })));
  assert.deepEqual(twice.map((r) => r.status).sort(), [201, 409]);
});

test('цол: жагсаалтад байгаа, хянагдаж буй нь тэмдэгтэй; амжилтад сүүлийн хүсэлт, татгалзсан нь сарын дараа алга', async () => {
  const admin = await h.adminRow('staff');
  const { w, call } = await person();
  const [own, ask, free] = await db.Title.bulkCreate(['Ц1', 'Ц2', 'Ц3'].map((name, i) => ({ name, order: 50 + i, level: 'uls' })));
  await db.WrestlerTitle.create({ wrestlerId: w.id, titleId: own.id, year: 2020, naadam: '' });
  const send = (t) => call('POST', 'title-requests', { titleId: t.id, year: 2024, naadam: 'Улсын наадам' }, { buffer: h.JPG });
  const first = (await send(ask)).body;
  const states = async () => (await call('GET', 'titles')).body.filter((t) => t.name.startsWith('Ц')).map((t) => t.state);
  assert.deepEqual(await states(), ['owned', 'pending', null]);
  const shown = async () => (await call('GET', 'record')).body.requests.map((r) => [r.title.name, r.status, r.reason]);
  assert.deepEqual(await shown(), [['Ц2', 'pending', '']]);
  await decide('titles', first.id, { approve: false, reason: 'Зураг бүдэг', admin });
  assert.deepEqual([await states(), await shown()], [['owned', null, null], [['Ц2', 'rejected', 'Зураг бүдэг']]]);
  await decide('titles', (await send(free)).body.id, { approve: true, admin });
  assert.deepEqual(await shown(), [['Ц2', 'rejected', 'Зураг бүдэг']]);
  const record = (await call('GET', 'record')).body;
  assert.equal(record.currentYear, Number(h.today().slice(0, 4)));
  assert.deepEqual(record.titles.map((t) => t.title.name), ['Ц3', 'Ц1']);
  await send(ask);
  assert.deepEqual(await shown(), [['Ц2', 'pending', '']]);
  await decide('titles', (await db.TitleRequest.findOne({ where: { status: 'pending', wrestlerId: w.id } })).id, { approve: false, reason: 'x', admin });
  h.at(new Date(Date.now() + 31 * 24 * 3600e3).toISOString());
  assert.deepEqual(await shown(), []);
});
