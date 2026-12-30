// Алтан цомын логик. Бүх нэр зохиомол.
const { test, before, after, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');
const altan = require('../src/services/altan');
const teams = require('../src/services/altanTeams');

const { AuditLog, Meeting, PointEntry, Season, SeasonRecord, TeamBout, TeamMember } = h.db;
before(h.setup);
after(h.teardown);
// Нэг л улирал явагдана: тест бүр өөрийнхөө улирлыг хаана
afterEach(() => Season.update({ status: 'finished' }, { where: { status: 'live' } }));

const settled = async (list) => (await Promise.allSettled(list)).map((r) => (r.status === 'fulfilled' ? 'ok' : r.reason.status));
const is409 = { status: 409 };
const bouts = (id) => TeamBout.findAll({ where: { meetingId: id }, order: [['round', 'ASC'], ['position', 'ASC']] });
const meet = async (s, a, b, fields = {}) => altan.createMeeting(s.id, {
  stage: 'league', round: 1, homeId: a.id, awayId: b.id, date: h.today(), time: '00:00', location: 'Танхим', ...fields,
});
// Эхэлсэн уулзалт: багийн эхний 5 бөх
async function live(options) {
  const { s, entries: [a, b] } = await h.season(options);
  const m = await meet(s, a, b);
  await altan.saveLineup(m.id, { home: a.ids.slice(0, s.lineupSize), away: b.ids.slice(0, s.lineupSize) });
  await altan.startMeeting(m.id);
  return { s, a, b, m };
}
const playRound = async (id, round, winner = (b) => b.homeId) => {
  for (const b of await bouts(id)) if (b.round === round && b.status !== 'done') await altan.setBoutResult(b.id, winner(b));
};

test('хуваарь: 25 барилдаан, даваанд нэг удаа, өрсөлдөгч бүртэй яг нэг удаа', () => {
  for (const n of [1, 3, 5, 7]) {
    const home = Array.from({ length: n }, (_, i) => i + 1);
    const away = home.map((x) => x + 100);
    const rows = altan.schedule(home, away);
    assert.equal(rows.length, n * n);
    assert.equal(new Set(rows.map((r) => `${r.homeId}:${r.awayId}`)).size, n * n);
    for (let round = 1; round <= n; round++) {
      const r = rows.filter((x) => x.round === round);
      assert.deepEqual(r.map((x) => x.homeId).sort((x, y) => x - y), home);
      assert.deepEqual(r.map((x) => x.awayId).sort((x, y) => x - y), away);
      assert.deepEqual(r.map((x) => x.position), home);
    }
  }
  assert.throws(() => altan.schedule([1, 2], [3]), { status: 400 });
  assert.throws(() => altan.schedule([1, 1], [3, 4]), { status: 400 });
  assert.throws(() => altan.schedule([1, 2], [2, 4]), { status: 400 });
});

test('ялах оноо тохиргооноос: нийт барилдааны тал + 1', () => {
  assert.deepEqual([1, 3, 5, 7].map((lineupSize) => altan.winningScore({ lineupSize })), [1, 5, 13, 25]);
});

test('хүснэгт: хожил, цөөн хожигдол, авсан барилдаан; тэнцвэл байраа хуваана', () => {
  const m = (homeId, awayId, homeScore, extra = {}) => ({ homeId, awayId, homeScore, awayScore: 25 - homeScore, status: 'done', stage: 'league', ...extra });
  const rows = altan.table([1, 2, 3, 4, 5], [
    m(1, 2, 13), m(1, 3, 13), // 1: 2-0, 26
    m(2, 3, 20), m(2, 4, 5), // 2: 1-2, 37
    // 4: 1-0, 20: хожил тэнцүү ч хожигдолгүй тул 2-оос дээр
    m(5, 1, 24, { status: 'cancelled' }), m(5, 1, 24, { stage: 'final' }), m(5, 1, 24, { status: 'live' }),
  ], 2);
  assert.deepEqual(rows.map((r) => [r.entryId, r.rank, r.wins, r.losses, r.boutsWon, r.playoff]), [
    [1, 1, 2, 0, 26, true], [4, 2, 1, 0, 20, true], [2, 3, 1, 2, 37, false], [5, 4, 0, 0, 0, false], [3, 5, 0, 2, 17, false],
  ]);
  // Хилийн байрыг хуваасан: 2, 2, 4 ба хэн гарах нь тодорхойгүй
  const tied = altan.table([1, 2, 3, 4], [m(1, 4, 20), m(2, 4, 15), m(3, 4, 15)], 2);
  assert.deepEqual(tied.map((r) => [r.entryId, r.rank, r.playoff]), [[1, 1, true], [2, 2, false], [3, 2, false], [4, 4, false]]);
  assert.ok(altan.table([1, 2, 3], [], 2).every((r) => r.rank === 1 && !r.playoff));
});

test('бүтэн уулзалт: 13-т хүрсэн ч бүх 25 барилдана, чансаа, жилийн дүнд орохгүй', async () => {
  const { s, a, b, m } = await live();
  for (const round of [1, 2, 3]) {
    await playRound(m.id, round);
    await assert.rejects(altan.finishMeeting(m.id), is409);
  }
  assert.deepEqual(altan.scoreOf(await bouts(m.id)), { homeScore: 15, awayScore: 0 });
  await playRound(m.id, 4, (x) => x.awayId);
  await playRound(m.id, 5, (x) => x.awayId);
  assert.deepEqual((await settled([altan.finishMeeting(m.id), altan.finishMeeting(m.id)])).sort(), [409, 'ok']);
  await m.reload();
  assert.deepEqual([m.status, m.homeScore, m.awayScore, m.resultOnly], ['done', 15, 10, false]);
  const [last] = (await bouts(m.id)).filter((x) => x.resultNo === 25);
  await assert.rejects(altan.undoBout(last.id), is409);
  await assert.rejects(altan.setScore(m.id, { homeScore: 20, awayScore: 5, seenNo: m.resultNo }), is409);
  assert.deepEqual([await PointEntry.count(), await SeasonRecord.count()], [0, 0]);
  const rows = altan.table([a.id, b.id], await Meeting.findAll({ where: { seasonId: s.id } }), 1);
  assert.deepEqual(rows.map((r) => [r.entryId, r.wins, r.losses, r.boutsWon]), [[a.id, 1, 0, 15], [b.id, 0, 1, 10]]);
});

test('даваа дуустал дараагийнх эхлэхгүй, нэг давааны хэд хэдэн барилдаан зэрэг явна', async () => {
  const { m } = await live();
  const list = await bouts(m.id);
  for (const x of list.slice(0, 5)) await altan.startBout(x.id);
  assert.equal((await bouts(m.id)).filter((x) => x.status === 'live').length, 5);
  await assert.rejects(altan.startBout(list[0].id), is409);
  await assert.rejects(altan.startBout(list[5].id), is409);
  await assert.rejects(altan.setBoutResult(list[5].id, list[5].homeId), is409);
  await playRound(m.id, 1);
  await altan.startBout(list[5].id);
});

test('хоёр ажилтан зэрэг: нэг дүн орж, нөгөөд нь 409; өөр барилдаанууд хоёул орно', async () => {
  const { m } = await live();
  const [x, y, z] = await bouts(m.id);
  assert.deepEqual((await settled([altan.setBoutResult(x.id, x.homeId), altan.setBoutResult(x.id, x.awayId)])).sort(), [409, 'ok']);
  assert.equal(await AuditLog.count({ where: { entity: 'team_bout', entityId: x.id, action: 'result' } }), 1);
  assert.deepEqual(await settled([altan.setBoutResult(y.id, y.homeId), altan.setBoutResult(z.id, z.homeId)]), ['ok', 'ok']);
  assert.deepEqual((await bouts(m.id)).slice(0, 3).map((b) => b.resultNo).sort(), [1, 2, 3]);
});

test('ялагч заавал хоёр бөхийн нэг; DB өөрөө ч зөвшөөрөхгүй', async () => {
  const { a, m } = await live();
  const [x, y] = await bouts(m.id);
  await assert.rejects(altan.setBoutResult(x.id, y.homeId), { status: 400 });
  await assert.rejects(altan.setBoutResult(x.id, null), { status: 400 });
  await assert.rejects(x.update({ status: 'done', winnerId: y.homeId }), /team_bouts_winner_ck/);
  await x.reload();
  await assert.rejects(x.update({ status: 'done' }), /team_bouts_done_ck/);
  await x.reload();
  await assert.rejects(x.update({ awayId: x.homeId }), /team_bouts_pair_ck/);
  await assert.rejects(m.update({ awayId: a.id }), /meetings_pair_ck/);
  await m.reload();
  await assert.rejects(m.update({ status: 'done' }), /meetings_done_ck/);
});

test('буцаах: зөвхөн сүүлийнх, дараагийн даваа эхлээгүй бол; хоцорсон дүн 409', async () => {
  const { m } = await live();
  const list = await bouts(m.id);
  const [x, y] = list;
  const seen = { homeId: x.homeId, awayId: x.awayId, undoNo: 0 };
  await assert.rejects(altan.setBoutResult(x.id, x.homeId, { seen: { ...seen, awayId: 9999 } }), is409);
  await altan.setBoutResult(y.id, y.homeId);
  await altan.setBoutResult(x.id, x.homeId, { seen });
  await assert.rejects(altan.undoBout(y.id), is409);
  assert.deepEqual((await settled([altan.undoBout(x.id), altan.undoBout(x.id)])).sort(), [409, 'ok']);
  await x.reload();
  assert.deepEqual([x.status, x.winnerId, x.resultNo, x.undoNo], ['live', null, null, 1]);
  await assert.rejects(altan.setBoutResult(x.id, x.homeId, { seen }), is409);
  await altan.setBoutResult(x.id, x.awayId, { seen: { ...seen, undoNo: 1 } });
  await playRound(m.id, 1);
  const last = altan.lastResult(await bouts(m.id));
  await altan.startBout(list[5].id);
  await assert.rejects(altan.undoBout(last.id), is409);
});

test('орлуулга: эхлээгүй дараагийн даваанаас, дууссан барилдаан хуучин бөхөд үлдэнэ', async () => {
  const { a, b, m } = await live();
  const [out, back] = [a.ids[0], a.ids[5]];
  await assert.rejects(altan.substitute(m.id, { side: 'home', outId: out, inId: b.ids[6] }), is409); // өөр багийн бөх
  await assert.rejects(altan.substitute(m.id, { side: 'home', outId: out, inId: a.ids[1] }), is409); // аль хэдийн барилдах
  await assert.rejects(altan.substitute(m.id, { side: 'home', outId: a.ids[6], inId: back }), is409); // талбайд алга
  const [first] = await bouts(m.id);
  await altan.startBout(first.id); // 1-р даваа эхэлсэн: 2-оос
  await assert.rejects(altan.substitute(m.id, { side: 'home', outId: out, inId: back, round: 1 }), is409);
  assert.equal((await altan.substitute(m.id, { side: 'home', outId: out, inId: back, round: 2 })).round, 2);
  await playRound(m.id, 1);
  await playRound(m.id, 2);
  // Хоёр тал зэрэг, мөн гарсан бөх буцаж орно
  await altan.substitute(m.id, { side: 'away', outId: b.ids[2], inId: b.ids[7] });
  await altan.substitute(m.id, { side: 'home', outId: back, inId: out });
  for (const r of [3, 4, 5]) await playRound(m.id, r);
  const list = await bouts(m.id);
  assert.equal(new Set(list.map((x) => `${x.homeId}:${x.awayId}`)).size, 25);
  assert.deepEqual([list.filter((x) => x.homeId === out).length, list.filter((x) => x.homeId === back).length], [4, 1]);
  assert.equal(list[0].homeId, out);
  await assert.rejects(altan.substitute(m.id, { side: 'home', outId: out, inId: back }), is409);
  await altan.finishMeeting(m.id);
});

test('орлуулга: хоёр бөх дахин таарахаар бол 409', async () => {
  const { a, m } = await live();
  await playRound(m.id, 1);
  // a0 1-р даваанд b0-той барилдаад гарна. a1 5-р даваанд b0-той таарах тул a0 түүний оронд орж чадахгүй.
  await altan.substitute(m.id, { side: 'home', outId: a.ids[0], inId: a.ids[5] });
  await assert.rejects(altan.substitute(m.id, { side: 'home', outId: a.ids[1], inId: a.ids[0] }), is409);
});

test('бүрэлдэхүүн: яг 5, зөвхөн багийн бөх, эхлэхээс өмнө дахин оруулж болно', async () => {
  const { s, entries: [a, b] } = await h.season();
  const m = await meet(s, a, b);
  const five = (x, from = 0) => x.ids.slice(from, from + 5);
  await assert.rejects(altan.startMeeting(m.id), is409);
  await assert.rejects(altan.saveLineup(m.id, { home: a.ids.slice(0, 4), away: five(b) }), { status: 400 });
  await assert.rejects(altan.saveLineup(m.id, { home: [...a.ids.slice(0, 4), b.ids[7]], away: five(b) }), is409);
  await altan.saveLineup(m.id, { home: five(a), away: five(b) });
  await altan.saveLineup(m.id, { home: five(a, 3), away: five(b) });
  assert.equal(await TeamBout.count({ where: { meetingId: m.id } }), 25);
  // Бүрэлдэхүүнд байгаа бөхийг багаас хасахгүй, ороогүйг нь болно
  const without = (id) => ({ wrestlerIds: a.ids.filter((x) => x !== id), captainId: a.ids[1] });
  await assert.rejects(teams.setMembers(a.id, without(a.ids[4])), is409);
  await teams.setMembers(a.id, without(a.ids[0]));
  assert.deepEqual((await settled([altan.startMeeting(m.id), altan.startMeeting(m.id)])).sort(), [409, 'ok']);
  await assert.rejects(altan.saveLineup(m.id, { home: five(a, 3), away: five(b) }), is409);
});

test('зөвхөн эцсийн оноо: нийлбэр 25, барилдаангүй, зэрэг оруулахад нэг нь', async () => {
  const { s, entries: [a, b, c] } = await h.season({ count: 3 });
  const m = await meet(s, a, b);
  const score = (homeScore, awayScore, seenNo = null) => altan.setScore(m.id, { homeScore, awayScore, seenNo });
  for (const [x, y] of [[17, 7], [26, -1], [0, 0]]) await assert.rejects(score(x, y), { status: 400 });
  await altan.saveLineup(m.id, { home: a.ids.slice(0, 5), away: b.ids.slice(0, 5) });
  assert.deepEqual((await settled([score(17, 8), score(8, 17)])).sort(), [409, 'ok']);
  await m.reload();
  assert.deepEqual([m.status, m.resultOnly, m.homeScore + m.awayScore, await TeamBout.count({ where: { meetingId: m.id } })], ['done', true, 25, 0]);
  await score(21, 4, m.resultNo); // засвар
  await assert.rejects(score(20, 5, m.resultNo), is409);
  const future = await meet(s, a, c, { round: 2, date: h.addDays(h.today(), 3) });
  await assert.rejects(altan.setScore(future.id, { homeScore: 17, awayScore: 8, seenNo: null }), is409);
  const log = await AuditLog.findAll({ where: { entity: 'meeting', entityId: m.id, action: 'score' }, order: [['id', 'ASC']] });
  assert.deepEqual(log.map((l) => Boolean(l.data.before)), [false, true]);
});

test('дахин нээх: хүснэгтээс хасагдаж, дүнг засаад дахин дуусгана', async () => {
  const { s, a, b, m } = await live();
  for (const r of [1, 2, 3, 4, 5]) await playRound(m.id, r);
  await altan.finishMeeting(m.id);
  const wins = async () => altan.table([a.id, b.id], await Meeting.findAll({ where: { seasonId: s.id } }), 1).map((r) => [r.entryId, r.wins, r.boutsWon]);
  assert.deepEqual((await wins())[0], [a.id, 1, 25]);
  await altan.reopenMeeting(m.id);
  await m.reload();
  assert.deepEqual([m.status, m.homeScore, m.resultNo, m.undoNo], ['live', null, null, 1]);
  assert.deepEqual((await wins()).map((r) => r[1]), [0, 0]);
  await assert.rejects(altan.reopenMeeting(m.id), is409);
  const last = altan.lastResult(await bouts(m.id));
  await altan.undoBout(last.id);
  await altan.setBoutResult(last.id, last.awayId);
  await altan.finishMeeting(m.id);
  assert.deepEqual((await wins())[0], [a.id, 1, 24]);
  assert.equal(await AuditLog.count({ where: { entity: 'meeting', entityId: m.id, action: 'reopen' } }), 1);
  // Зөвхөн оноотой уулзалт товлосон төлөвт буцна
  const typed = await meet(s, a, b, { round: 2 });
  await altan.setScore(typed.id, { homeScore: 20, awayScore: 5, seenNo: null });
  await altan.reopenMeeting(typed.id);
  await typed.reload();
  assert.deepEqual([typed.status, typed.resultOnly, typed.homeScore], ['scheduled', false, null]);
});

test('уулзалт: тойрогт баг нэг удаа, цуцалсан бол чөлөөлөгдөнө, засах, шигшээ тойрогт дугааргүй', async () => {
  const { s, entries: [a, b, c] } = await h.season({ count: 3 });
  const m = await meet(s, a, b);
  await assert.rejects(meet(s, c, a), is409);
  await assert.rejects(meet(s, a, a), { status: 400 });
  await assert.rejects(meet(s, a, c, { round: 8 }), { status: 400 });
  await assert.rejects(meet(s, a, { id: 99999 }), { status: 400 });
  assert.deepEqual((await settled([meet(s, a, c, { round: 2 }), meet(s, b, a, { round: 2 })])).sort(), [409, 'ok']);
  await altan.updateMeeting(m.id, { date: '2027-01-30', time: '14:30', location: 'Өөр танхим' });
  await m.reload();
  assert.deepEqual([m.startsAt.toISOString(), m.location, m.round], ['2027-01-30T06:30:00.000Z', 'Өөр танхим', 1]);
  await assert.rejects(altan.updateMeeting(m.id, { date: '2027-01-30', time: '14:30', location: 'Т', round: 2 }), is409);
  await altan.cancelMeeting(m.id);
  await assert.rejects(altan.cancelMeeting(m.id), is409);
  await assert.rejects(altan.startMeeting(m.id), is409);
  await meet(s, c, a);
  const final = await meet(s, a, b, { stage: 'final', round: undefined });
  assert.equal(final.round, null);
});

test('улирал: нэг л улирал явагдана, эхлэх, дуусах нөхцөл, тохиргоо түгжигдэнэ', async () => {
  await assert.rejects((async () => teams.createSeason({ name: 'Тэгш', rounds: 3, lineupSize: 4 }))(), { status: 400 });
  await assert.rejects((async () => teams.createSeason({ name: 'Цөөн', rounds: 3, lineupSize: 5, squadSize: 4 }))(), { status: 400 });
  const one = await h.season({ start: false });
  const two = await h.season({ start: false });
  const empty = await h.season({ count: 1, start: false });
  await assert.rejects(teams.startSeason(empty.s.id), is409);
  assert.deepEqual((await settled([teams.startSeason(one.s.id), teams.startSeason(two.s.id)])).sort((x, y) => String(x).localeCompare(y)), [409, 'ok']);
  const s = await Season.findOne({ where: { status: 'live' } });
  const { entries: [a, b] } = s.id === one.s.id ? one : two;
  await assert.rejects(teams.updateSeason(s.id, { lineupSize: 3 }), is409);
  await teams.updateSeason(s.id, { name: 'Шинэ нэр', lineupSize: 5 });
  await assert.rejects(teams.addTeam(s.id, { name: 'Хожуу', letters: 'ХХ', color: '#000000' }), is409);
  await assert.rejects(teams.removeTeam(a.id), is409);
  const m = await meet(s, a, b);
  await assert.rejects(teams.finishSeason(s.id), is409);
  await altan.cancelMeeting(m.id);
  await teams.finishSeason(s.id);
  await assert.rejects(meet(s, a, b), is409);
  await assert.rejects(teams.setMembers(a.id, { wrestlerIds: a.ids, captainId: a.ids[0] }), is409);
  // Ноорог, уулзалтгүй улирлыг л устгана
  await assert.rejects(teams.deleteSeason(s.id), is409);
  await teams.deleteSeason(empty.s.id);
  assert.equal(await Season.count({ where: { id: empty.s.id } }), 0);
});

test('баг: нэг улиралд нэг бөх нэг багт, яг нэг ахлагч, 8-аас хэтрэхгүй, хоцорсон засвар 409', async () => {
  const { s, entries: [a, b] } = await h.season({ start: false });
  const extra = await h.wrestlers(2);
  const [x, y] = extra.map((w) => w.id);
  await assert.rejects(teams.setMembers(a.id, { wrestlerIds: [...a.ids, x], captainId: x }), is409);
  await assert.rejects(teams.setMembers(a.id, { wrestlerIds: [b.ids[0]] }), is409);
  await assert.rejects(teams.setMembers(a.id, { wrestlerIds: a.ids, captainId: x }), { status: 400 });
  await assert.rejects(teams.setMembers(a.id, { wrestlerIds: [999999] }), { status: 404 });
  await teams.setMembers(a.id, { wrestlerIds: a.ids }); // ноорогт ахлагчгүй байж болно
  await assert.rejects(teams.startSeason(s.id), is409);
  await teams.setMembers(a.id, { wrestlerIds: a.ids, captainId: a.ids[2] });
  await teams.startSeason(s.id);
  await assert.rejects(teams.setMembers(a.id, { wrestlerIds: a.ids }), is409);
  await assert.rejects(teams.setMembers(a.id, { wrestlerIds: a.ids.slice(0, 4), captainId: a.ids[0] }), is409);
  // Хоёр ажилтан ижил жагсаалтаас эхэлсэн: хоёр дахь нь эхнийхийг дарж бичихгүй
  const swap = (id) => teams.setMembers(a.id, { wrestlerIds: [...a.ids.slice(0, 7), id], captainId: a.ids[0], seen: a.ids });
  assert.deepEqual((await settled([swap(x), swap(y)])).sort(), [409, 'ok']);
  assert.deepEqual(await TeamMember.count({ where: { teamEntryId: a.id, captain: true } }), 1);
  await assert.rejects(TeamMember.create({ seasonId: s.id, teamEntryId: b.id, wrestlerId: a.ids[0], order: 9 }), /unique|Validation/i);
});
