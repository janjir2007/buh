const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');
const r = require('../src/services/requests');
const { transition } = require('../src/services/tournaments');
const bracket = require('../src/services/bracket');

const { Entry, ProfileChange, RoleRequest, Title, TitleRequest, User, Wrestler, WrestlerTitle } = h.db;
let admin;
before(async () => { await h.setup(); admin = await h.adminRow('staff'); });
after(h.teardown);

const save = (create) => create('x.jpg');
const user = () => User.create({ name: 'Хэрэглэгч', phone: h.nextPhone() });
const open = (fields = {}) => h.tournament({ status: 'registration', date: h.addDays(h.today(), 10), ...fields }).then((x) => x.t);
const approve = (type, id, options) => r.decide(type, id, { approve: true, admin, options });
const reject = (type, id) => r.decide(type, id, { approve: false, reason: 'Зураг бүдэг', admin });
const settled = async (list) => (await Promise.allSettled(list)).map((x) => (x.status === 'fulfilled' ? 'ok' : x.reason.status ?? x.reason.name)).sort();

test('тэмцээнд орох: бүртгэлийн хугацаа, төлөв', async () => {
  const w = await h.wrestler();
  const later = await open({ registrationOpensAt: h.addDays(h.today(), 1) });
  await assert.rejects(r.submitEntry(w.id, later.id), { status: 409 });
  const past = await open({ registrationClosesAt: h.addDays(h.today(), -1) });
  await assert.rejects(r.submitEntry(w.id, past.id), { status: 409 });
  const closed = await open({ status: 'closed' });
  await assert.rejects(r.submitEntry(w.id, closed.id), { status: 409 });
  const draft = await open({ status: 'draft' });
  await assert.rejects(r.submitEntry(w.id, draft.id), { status: 404 });
  const lastDay = await open({ registrationClosesAt: h.today() });
  assert.equal((await r.submitEntry(w.id, lastDay.id)).status, 'pending');
});

test('тэмцээнд орох: давхар 409, татгалзсаны дараа дахин, болих', async () => {
  const t = await open();
  const w = await h.wrestler();
  assert.deepEqual(await settled([r.submitEntry(w.id, t.id), r.submitEntry(w.id, t.id)]), [409, 'ok']);
  const e = await Entry.findOne({ where: { tournamentId: t.id } });
  await assert.rejects(r.decide('entries', e.id, { approve: false, admin }), { status: 400 });
  await reject('entries', e.id);
  await assert.rejects(approve('entries', e.id), { status: 409 });
  await r.submitEntry(w.id, t.id);
  await r.cancelEntry(w.id, t.id);
  await assert.rejects(r.cancelEntry(w.id, t.id), { status: 404 });
});

test('size: хоёр ажилтан сүүлийн суудлыг зэрэг батлахад нэг нь 409', async () => {
  const t = await open({ size: 2 });
  const list = await h.wrestlers(4);
  const entries = await Promise.all(list.slice(0, 3).map((w) => r.submitEntry(w.id, t.id)));
  await approve('entries', entries[0].id);
  assert.deepEqual(await settled([approve('entries', entries[1].id), approve('entries', entries[2].id)]), [409, 'ok']);
  assert.equal(await r.approvedCount(t.id), 2);
  await assert.rejects(r.submitEntry(list[3].id, t.id), { status: 409 });
});

test('оноолт хийсний дараа батлах, болих 409; дахин нээвэл оноолт арилна', async () => {
  const { t, list } = await h.tournament({ n: 2, status: 'registration', date: h.addDays(h.today(), 5) });
  const late = await r.submitEntry((await h.wrestler()).id, t.id);
  await transition(t.id, 'close', admin);
  await bracket.draw(t.id);
  await assert.rejects(approve('entries', late.id), { status: 409 });
  await assert.rejects(r.cancelEntry(list[0].id, t.id), { status: 409 });
  await transition(t.id, 'reopen', admin);
  await approve('entries', late.id);
});

test('бөхийн эрх: холбох, нэг бөхийг хоёр хүн авахгүй, давхар шийдэхгүй', async () => {
  const [a, b] = [await user(), await user()];
  const w = await h.wrestler();
  const data = { name: 'Г.Даваадорж', aimag: 'Төв' };
  const ra = await r.submitRole(a.id, data, save);
  const rb = await r.submitRole(b.id, data, save);
  await assert.rejects(r.submitRole(a.id, data, save), { status: 409 });
  await assert.rejects(approve('roles', ra.id), { status: 400 });
  assert.deepEqual(await settled([approve('roles', ra.id, { wrestlerId: w.id }), approve('roles', rb.id, { wrestlerId: w.id })]), [409, 'ok']);
  const winner = (await w.reload()).userId;
  await assert.rejects(r.submitRole(winner, data, save), { status: 409 });
  const other = winner === a.id ? rb : ra;
  assert.equal((await other.reload()).status, 'pending');
  await approve('roles', other.id, { create: true });
  const made = await Wrestler.findOne({ where: { userId: other.userId } });
  assert.deepEqual([made.name, made.aimag], ['Г.Даваадорж', 'Төв']);
  await assert.rejects(reject('roles', other.id), { status: 409 });
  // DB түвшинд ч
  await assert.rejects(made.update({ userId: winner }), { name: 'SequelizeUniqueConstraintError' });
});

test('цол: батлахад нэмэгдэж ахина, доод цол одоогийнхыг бууруулахгүй', async () => {
  const [low, mid, high] = await Title.bulkCreate([['Т1', 1], ['Т2', 2], ['Т3', 3]].map(([name, order]) => ({ name, order, level: 'uls' })));
  const w = await h.wrestler({ titleId: mid.id });
  const data = (t) => ({ titleId: t.id, year: 2020, naadam: 'Улсын наадам' });
  const up = await r.submitTitle(w.id, data(high), save);
  assert.equal((await w.reload()).titleId, mid.id);
  await assert.rejects(r.submitTitle(w.id, data(high), save), { status: 409 });
  await approve('titles', up.id);
  assert.equal((await w.reload()).titleId, high.id);
  await approve('titles', (await r.submitTitle(w.id, data(low), save)).id);
  assert.equal((await w.reload()).titleId, high.id);
  assert.equal(await WrestlerTitle.count({ where: { wrestlerId: w.id } }), 2);
  await assert.rejects(r.submitTitle(w.id, data(high), save), { status: 409 });
  await assert.rejects(r.submitTitle(w.id, { ...data(mid), year: 2999 }, save), { status: 400 });
  assert.equal(await TitleRequest.count({ where: { status: 'pending' } }), 0);
});

test('мэдээлэл засах: батлахад л өөрчлөгдөнө, утас давхцвал 409', async () => {
  const u = await user();
  const w = await h.wrestler({ weight: 118, userId: u.id });
  const c = await r.submitProfileChange(w, u, { field: 'weight', value: 121 });
  assert.deepEqual([c.oldValue, c.newValue], ['118', '121']);
  assert.equal((await w.reload()).weight, 118);
  await assert.rejects(r.submitProfileChange(w, u, { field: 'weight', value: 125 }), { status: 409 });
  await assert.rejects(r.submitProfileChange(w, u, { field: 'userId', value: 1 }), { status: 400 });
  await assert.rejects(r.submitProfileChange(w, u, { field: 'height', value: 9999 }), { status: 400 });
  await approve('profiles', c.id);
  assert.equal((await w.reload()).weight, 121);

  const phone = h.nextPhone();
  await assert.rejects(r.submitProfileChange(w, u, { field: 'phone', value: phone }), { status: 400 });
  const p = await r.submitProfileChange(w, u, { field: 'phone', value: phone }, undefined, phone);
  const taken = await User.create({ name: 'Б', phone });
  await assert.rejects(approve('profiles', p.id), { status: 409 });
  assert.equal((await ProfileChange.findByPk(p.id)).status, 'pending');
  await taken.destroy();
  await approve('profiles', p.id);
  assert.equal((await u.reload()).phone, phone);
});

test('хоёр ажилтан нэг хүсэлтийг зэрэг шийдэхэд нэг нь 409', async () => {
  const q = await r.submitRole((await user()).id, { name: 'Б', aimag: 'Төв' }, save);
  assert.deepEqual(await settled([approve('roles', q.id, { create: true }), reject('roles', q.id)]), [409, 'ok']);
  assert.notEqual((await RoleRequest.findByPk(q.id)).status, 'pending');
});
