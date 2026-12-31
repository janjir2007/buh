// Алтан цомын демо. --sample: git-д байгаа зохиомол өгөгдөл (data/altanSample.js), reference/ хэрэггүй.
// Сонголтгүй бол reference/v2/altan-tsom-data.json-оос багууд, бүрэлдэхүүн, дүн: зөвхөн локал.
// Тэр файлд жинхэнэ хүн, компани бий, нийтлэх зөвшөөрөлгүй: файл, доторх нэрийг git-д ХЭЗЭЭ Ч оруулахгүй.
// Хэрэглээ: npm run altan-demo -- --sample зохиомол өгөгдлөөр үүсгэнэ (дахин ажиллуулахад давхардахгүй)
//           npm run altan-demo             reference/-ийн файлаас үүсгэнэ
//           npm run altan-demo -- --remove зөвхөн өөрийнхөө үүсгэснийг устгана
require('./config/env');
const fs = require('fs');
const path = require('path');
const { Op } = require('sequelize');
const db = require('./models');
const sample = require('./data/altanSample');
const altan = require('./services/altan');
const teams = require('./services/altanTeams');
const audit = require('./services/audit');
const { clock, today, addDays } = require('./services/dates');
const { removePublic } = require('./services/files');

const { sequelize, AuditLog, Season, Team, TeamCoach, TeamEntry, TeamMember, Title, Wrestler } = db;
const FILE = path.join(__dirname, '../../reference/v2/altan-tsom-data.json');
const PLACE = 'Бөхийн өргөө, Улаанбаатар';
const TIME = '14:00'; // эх сурвалжид цаг байхгүй
// Үүсгэсэн мөрийн дугаарууд AuditLog-ийн энэ үйлдэлд: --remove өөр юманд хүрэхгүй
const MARK = 'altan_demo';

const ALIASES = { 'Улсын гарди': 'Улсын гарьд' };
const titleName = (name) => ALIASES[name] ?? name;
const levelOf = (name) => (name.startsWith('Аймгийн') ? 'aimag' : name.startsWith('Сумын') ? 'sum' : 'uls');
// Дутуу цолын эрэмбэ: хурц арслан нь аймгийн арслан, улсын начин хоёрын хооронд; бусад нь хамгийн дээр
const TOP_TITLES = ['Даян аварга', 'Дархан аварга'];

function readData() {
  if (!fs.existsSync(FILE)) throw new Error('reference/v2/altan-tsom-data.json олдсонгүй. Энэ файл git-д байхгүй. Зохиомол өгөгдлөөр: npm run altan-demo -- --sample');
  return JSON.parse(fs.readFileSync(FILE, 'utf8'));
}

function assertAllowed() {
  if (process.env.NODE_ENV === 'production') throw new Error('Production орчинд ажиллахгүй: зөвхөн локал демо.');
}

async function addTitles(names, transaction) {
  const have = new Map((await Title.findAll({ transaction })).map((t) => [t.name, t]));
  const made = [];
  const missing = [...new Set(names)].filter((n) => !have.has(n)).sort((a, b) => TOP_TITLES.indexOf(a) - TOP_TITLES.indexOf(b));
  for (const name of missing) {
    const [below, above] = [have.get('Аймгийн арслан'), have.get('Улсын начин')];
    const order = levelOf(name) === 'aimag' && below && above
      ? Math.floor((below.order + above.order) / 2)
      : Math.max(0, ...[...have.values()].map((t) => t.order)) + 10;
    const t = await Title.create({ name, level: levelOf(name), order }, { transaction });
    have.set(name, t);
    made.push(t.id);
  }
  return { titles: have, made };
}

// Нэр, цол хоёулаа таарсан ганц бөх байвал түүнийг ашиглана. Зөвхөн нэр нь таарсан бол өөр хүн байж болно: шинээр үүсгэнэ.
async function findWrestler(name, titleId, transaction) {
  const same = await Wrestler.findAll({ where: { name, titleId }, transaction });
  return same.length === 1 ? same[0] : null;
}

const marks = (transaction) => AuditLog.findAll({ where: { action: MARK, entity: 'season' }, order: [['id', 'ASC']], transaction });

async function create(data) {
  assertAllowed();
  return sequelize.transaction(async (transaction) => {
    // Зэрэг хоёр ажиллуулбал нэг нь хүлээнэ
    await sequelize.query("SELECT pg_advisory_xact_lock(hashtext('altan_demo'))", { transaction });
    const before = await marks(transaction);
    if (before.length) return { existing: true, seasonId: before.at(-1).entityId };
    if (await Season.count({ where: { status: 'live' }, transaction })) throw new Error('Өөр улирал явагдаж байна. Демо түүнд хүрэхгүй.');

    const people = data.teams.flatMap((t) => t.members);
    const { titles, made: titleIds } = await addTitles(people.map((m) => titleName(m.title)), transaction);
    const season = await teams.createSeason(data.season, { transaction });
    const made = { titles: titleIds, wrestlers: [], teams: [] };
    const entries = {};
    for (const t of data.teams) {
      const { name, shortName, letters, color, subtitle, about, companies } = t;
      const team = await Team.findOne({ where: { name }, transaction });
      const body = team ? { teamId: team.id } : { name, shortName, letters, color, subtitle, about, companies };
      const entry = await teams.addTeam(season.id, body, { transaction });
      if (!team) made.teams.push(entry.teamId);
      const wrestlerIds = [];
      let captainId = null;
      for (const m of t.members) {
        const titleId = titles.get(titleName(m.title)).id;
        // Зохиомол өгөгдөл: нэр нь таарсан ч жинхэнэ бөхийг жишээ багт хэзээ ч оруулахгүй
        let w = data.invented ? null : await findWrestler(m.name, titleId, transaction);
        if (!w) {
          w = await Wrestler.create({ name: m.name, titleId }, { transaction });
          made.wrestlers.push({ id: w.id, name: w.name });
        }
        wrestlerIds.push(w.id);
        if (m.captain) captainId = w.id;
      }
      await teams.setMembers(entry.id, { wrestlerIds, captainId }, { transaction });
      for (const { name: coach, title, honored } of t.coaches) await teams.addCoach(entry.id, { name: coach, title: titleName(title), honored }, { transaction });
      entries[t.key] = { id: entry.id, wrestlerIds };
    }
    await teams.startSeason(season.id, { transaction });

    const meet = (stageRound, home, away, date, time = TIME) => altan.createMeeting(season.id, {
      stage: 'league', round: stageRound, homeId: entries[home].id, awayId: entries[away].id, date, time, location: data.location ?? PLACE,
    }, { transaction });
    for (const m of data.meetings) {
      const meeting = await meet(m.round, m.home, m.away, m.date, m.time);
      await altan.setScore(meeting.id, { homeScore: m.score[0], awayScore: m.score[1], seenNo: null }, { transaction });
    }
    let liveId;
    if (data.live) {
      const { round, home, away, date, time } = data.live;
      liveId = (await playLive(await meet(round, home, away, date, time), entries[home], entries[away], transaction)).id;
      for (const m of data.upcoming) await meet(m.round, m.home, m.away, m.date, m.time);
    } else {
      liveId = await addInvented(data, meet, entries, transaction);
    }
    await audit(null, MARK, 'season', season.id, made, transaction);
    return { existing: false, seasonId: season.id, teams: data.teams.length, wrestlers: made.wrestlers.length, titles: titleIds.length, meetings: data.meetings.length, liveId };
  });
}

// Явагдаж буй уулзалт болгоно: 3 даваа дууссан, 9:6, 4-р даваа эхэлсэн
async function playLive(live, home, away, transaction) {
  const size = (await live.getSeason({ transaction })).lineupSize;
  await altan.saveLineup(live.id, { home: home.wrestlerIds.slice(0, size), away: away.wrestlerIds.slice(0, size) }, { transaction });
  await altan.startMeeting(live.id, { transaction });
  const bouts = await live.getBouts({ order: [['round', 'ASC'], ['position', 'ASC']], transaction });
  for (const [i, bout] of bouts.filter((x) => x.round <= 3).entries()) {
    await altan.setBoutResult(bout.id, i % 5 < 3 ? bout.homeId : bout.awayId, { transaction });
  }
  await altan.startBout(bouts.find((x) => x.round === 4).id, { transaction });
  return live;
}

// Файлд байхгүй, зохиомол: одоо явагдаж буй нэг уулзалт, нэг товлосон уулзалт
async function addInvented(data, meet, entries, transaction) {
  const keys = Object.keys(entries);
  const met = new Set(data.meetings.map((m) => [m.home, m.away].sort().join()));
  const free = keys.flatMap((a, i) => keys.slice(i + 1).map((b) => [a, b])).filter((p) => !met.has([...p].sort().join()));
  const last = Math.max(0, ...data.meetings.map((m) => m.round));
  if (!free.length || last + 2 > data.season.rounds) return null;
  const [a, b] = free[0];
  const live = await playLive(await meet(last + 1, a, b, today()), entries[a], entries[b], transaction);
  const next = free.find((p) => !p.includes(a)) ?? free[1];
  if (next) await meet(last + 2, ...next, addDays(today(clock.now()), 30));
  return live.id;
}

// Өөр газар ашиглагдсан бол үлдээнэ: барилдсан, оноотой, хэрэглэгчтэй, хүсэлттэй, өөр улирлын багт, ажилтан зассан
async function wrestlerUsed(w, transaction) {
  const { Match, PointEntry, Entry, TeamBout, RoleRequest, TitleRequest, ProfileChange, WrestlerTitle, NaadamResult, SeasonRecord } = db;
  if (w.userId || w.photo || w.cutout) return true;
  const id = w.id;
  const uses = [
    [AuditLog, { entity: 'wrestler', entityId: id }],
    [Match, { [Op.or]: [{ redId: id }, { blueId: id }] }],
    [TeamBout, { [Op.or]: [{ homeId: id }, { awayId: id }] }],
    ...[PointEntry, Entry, TeamMember, RoleRequest, TitleRequest, ProfileChange, WrestlerTitle, NaadamResult, SeasonRecord].map((M) => [M, { wrestlerId: id }]),
  ];
  for (const [Model, where] of uses) if (await Model.count({ where, transaction })) return true;
  return false;
}

async function remove() {
  assertAllowed();
  const { files, ...result } = await sequelize.transaction(async (transaction) => {
    await sequelize.query("SELECT pg_advisory_xact_lock(hashtext('altan_demo'))", { transaction });
    const out = { files: [], seasons: 0, teams: 0, wrestlers: 0, titles: 0, kept: 0 };
    for (const mark of await marks(transaction)) {
      const entries = (await TeamEntry.findAll({ where: { seasonId: mark.entityId }, attributes: ['id'], transaction })).map((e) => e.id);
      out.files.push(...(await TeamCoach.findAll({ where: { teamEntryId: entries }, transaction })).map((c) => c.photo));
      out.seasons += await Season.count({ where: { id: mark.entityId }, transaction });
      await teams.removeSeason(mark.entityId, transaction);
      for (const id of mark.data.teams) {
        const team = await Team.findByPk(id, { transaction });
        if (!team) continue;
        if (await TeamEntry.count({ where: { teamId: id }, transaction })) { out.kept += 1; continue; }
        out.files.push(team.logo);
        await team.destroy({ transaction });
        out.teams += 1;
      }
      for (const { id, name } of mark.data.wrestlers) {
        const w = await Wrestler.findByPk(id, { transaction });
        // Импорт дугаарыг эхнээс нь эхлүүлдэг: өөр хүн болсон байж болно
        if (!w || w.name !== name) continue;
        if (await wrestlerUsed(w, transaction)) { out.kept += 1; continue; }
        await w.destroy({ transaction });
        out.wrestlers += 1;
      }
      for (const id of mark.data.titles) {
        let used = 0;
        for (const M of [Wrestler, db.WrestlerTitle, db.TitleRequest]) used += await M.count({ where: { titleId: id }, transaction });
        if (used) { out.kept += 1; continue; }
        out.titles += await Title.destroy({ where: { id }, transaction });
      }
      // Тэмдгийг хаана: дахин үүсгэж болно. Үлдсэн зүйл ердийн өгөгдөл болно.
      await mark.update({ action: `${MARK}_removed` }, { transaction });
    }
    return out;
  });
  await Promise.all(files.map(removePublic));
  return result;
}

module.exports = { create, remove };

async function main() {
  const args = process.argv.slice(2);
  if (args.length > 1 || args.some((a) => !['--sample', '--remove'].includes(a))) throw new Error('Хэрэглээ: npm run altan-demo -- --sample | --remove');
  if (args[0] === '--remove') {
    const r = await remove();
    console.log(`Устгасан: ${r.seasons} улирал, ${r.teams} баг, ${r.wrestlers} бөх, ${r.titles} цол. Өөр газар ашигласан тул үлдсэн: ${r.kept}.`);
    return;
  }
  assertAllowed();
  const r = await create(args[0] === '--sample' ? sample() : readData());
  console.log(r.existing
    ? `Алтан цомын демо аль хэдийн байна (улирал №${r.seasonId}). Шинээр хийх бол эхлээд --remove.`
    : `Алтан цомын демо бэлэн: улирал №${r.seasonId}, ${r.teams} баг, ${r.wrestlers} шинэ бөх, ${r.titles} шинэ цол, ${r.meetings} дүн, явагдаж буй уулзалт №${r.liveId}.`);
}

if (require.main === module) {
  main()
    .catch((err) => {
      const noSchema = ['42P01', '42703'].includes(err.original?.code);
      console.error('Алдаа:', noSchema ? 'хүснэгтийн бүтэц бэлэн биш байна. Эхлээд npm run migrate ажиллуулна уу.' : err.message);
      process.exitCode = 1;
    })
    .finally(() => sequelize.close());
}
