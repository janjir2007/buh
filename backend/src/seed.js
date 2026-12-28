// Зөвхөн локал демо өгөгдөл. Бөх бүртгэлтэй санд юу ч нэмэхгүй, юу ч дарж бичихгүй.
require('./config/env');
const fs = require('fs');
const path = require('path');
const db = require('./models');
const { uploadDir } = require('./config/env');
const demo = require('./data/demo-data.json');
const extra = require('./data/seedData');
const bracket = require('./services/bracket');
const { clock, today, addDays } = require('./services/dates');
const { NO_TITLE } = require('./config/constants');
const { MIN_PASSWORD } = require('./services/validate');

const IMAGES = path.join(__dirname, '../../reference/images');

function password(key) {
  const value = process.env[key];
  if (!value) throw new Error(`${key} тохируулаагүй байна. backend/.env файлд утга өгнө үү.`);
  if (value.length < MIN_PASSWORD || Buffer.byteLength(value) > 72) throw new Error(`${key} ${MIN_PASSWORD}-72 тэмдэгт байна.`);
  return value;
}

// reference/ git-д байхгүй тул зураггүй ч seed ажиллана
function copyImage(file, missing) {
  const from = path.join(IMAGES, file);
  if (!fs.existsSync(from)) {
    missing.push(file);
    return null;
  }
  fs.mkdirSync(uploadDir, { recursive: true });
  fs.copyFileSync(from, path.join(uploadDir, `demo-${file}`));
  return `/uploads/demo-${file}`;
}

// "11-14" → seed-ийн өдрөөс хойш гарахгүй хамгийн ойрын тийм өдөр
function pastDate(monthDay, day) {
  const year = Number(day.slice(0, 4));
  return `${`${year}-${monthDay}` <= day ? year : year - 1}-${monthDay}`;
}

// Сугалааг demo-ийн хосуудтай тааруулна: админ гараар сольдогтой яг ижил замаар
async function arrange(tournament, pairs, transaction) {
  await tournament.reload({ transaction });
  const read = () => db.Match.findAll({
    where: { tournamentId: tournament.id, round: tournament.currentRound || 1 }, order: [['position', 'ASC']], transaction,
  });
  let rows = await read();
  for (let i = 0; i < pairs.length; i++) {
    for (const side of ['redId', 'blueId']) {
      if (rows[i][side] !== pairs[i][side]) rows = await bracket.swap(tournament.id, rows[i][side], pairs[i][side], { transaction });
    }
  }
  return rows;
}

async function playLive(tournament, byNo, transaction) {
  await bracket.draw(tournament.id, { seed: 1, transaction });
  for (const { matches } of demo.liveTournament.rounds) {
    const rows = await arrange(tournament, matches.map((m) => ({ redId: byNo[m.red].id, blueId: byNo[m.blue].id })), transaction);
    // Хосуудыг тааруулсны дараа батална: 1-р давааг start, дараагийнхыг confirmRound
    await (tournament.status === 'live' ? bracket.confirmRound : bracket.start)(tournament.id, { transaction });
    for (const [i, m] of matches.entries()) {
      if (m.status === 'pending') continue;
      const started = await bracket.startMatch(rows[i].id, { transaction });
      if (m.status === 'done') await bracket.setResult(rows[i].id, byNo[m.winner].id, { seed: 1, transaction });
      else await started.update({ startedAt: new Date(clock.now().getTime() - extra.liveClockSeconds * 1000) }, { transaction });
    }
  }
}

async function seed(transaction) {
  const adminPassword = password('ADMIN_PASSWORD');
  const demoPassword = password('DEMO_PASSWORD');
  const at = { transaction };
  if (await db.Wrestler.count(at)) return { skipped: true };
  const day = today();
  const missing = [];

  const username = (process.env.ADMIN_USERNAME || 'admin').trim().toLowerCase();
  if (!await db.Admin.count({ where: { username }, ...at })) {
    const admin = db.Admin.build({ username, name: 'Холбооны ажилтан', role: 'owner' });
    await admin.setPassword(adminPassword);
    await admin.save(at);
  }

  const makeUser = async (name, phone) => {
    const user = db.User.build({ name, phone });
    await user.setPassword(demoPassword);
    return user.save(at);
  };

  const titles = Object.fromEntries((await db.Title.bulkCreate(extra.titles, at)).map((t) => [t.name, t]));
  const [rule] = await db.PointRule.bulkCreate(demo.pointRules, at);

  const byNo = {};
  for (const w of demo.wrestlers) {
    if (w.title !== NO_TITLE && !titles[w.title]) throw new Error(`Цол олдсонгүй: ${w.title}`);
    byNo[w.no] = await db.Wrestler.create({
      name: w.name,
      aimag: w.aimag,
      titleId: titles[w.title]?.id ?? null,
      photo: w.photo ? copyImage(path.basename(w.photo), missing) : null,
      cutout: extra.cutouts[w.no] ? copyImage(extra.cutouts[w.no], missing) : null,
      ...extra.profiles[w.no]?.fields,
    }, at);
  }
  for (const [no, p] of Object.entries(extra.profiles)) {
    const wrestlerId = byNo[no].id;
    await db.SeasonRecord.create({ wrestlerId, year: Number(day.slice(0, 4)), ...p.season }, at);
    await db.WrestlerTitle.bulkCreate(Object.entries(p.titles).map(([year, name]) => ({ wrestlerId, year: Number(year), titleId: titles[name].id })), at);
    await db.NaadamResult.bulkCreate(Object.entries(p.naadam).map(([year, rounds]) => ({ wrestlerId, year: Number(year), rounds })), at);
  }
  for (const { date, points } of demo.importedPoints) {
    await db.PointEntry.bulkCreate(Object.entries(points).map(([no, n]) => ({
      wrestlerId: byNo[no].id, date: pastDate(date, day), points: n, source: 'import',
    })), at);
  }

  const viewer = await makeUser(extra.viewer.name, extra.viewer.phone);
  await db.Follow.bulkCreate(extra.viewer.follows.map((no) => ({ userId: viewer.id, wrestlerId: byNo[no].id })), at);
  const me = byNo[extra.wrestlerUser.no];
  await me.update({ userId: (await makeUser(me.name, extra.wrestlerUser.phone)).id }, at);

  const live = await db.Tournament.create({
    name: demo.liveTournament.name, date: day, registrationOpensAt: addDays(day, -30), registrationClosesAt: addDays(day, -3), location: extra.location, size: demo.liveTournament.size, pointRuleId: rule.id, status: 'closed',
  }, at);
  const entry = (tournamentId, status) => (w) => ({
    tournamentId, wrestlerId: byNo[w.no ?? w].id, status, decidedAt: status === 'pending' ? null : clock.now(),
  });
  await db.Entry.bulkCreate(demo.wrestlers.map(entry(live.id, 'approved')), at);
  await playLive(live, byNo, transaction);

  const announce = ({ name, in: days, opens, closes, size }) => db.Tournament.create({
    name, date: addDays(day, days), registrationOpensAt: addDays(day, opens), registrationClosesAt: addDays(day, closes), location: extra.location, size, pointRuleId: rule.id, status: 'registration',
  }, at);
  const winter = await announce(extra.winter);
  await announce(extra.spring);
  await db.Entry.bulkCreate([
    ...demo.wrestlers.filter((w) => w.no >= extra.winterApprovedFrom).map(entry(winter.id, 'approved')),
    ...extra.winterPending.map(entry(winter.id, 'pending')),
  ], at);
  return { missing };
}

// Нэг transaction: дундаа алдаа гарвал юу ч нэмэгдэхгүй
module.exports = () => db.sequelize.transaction(seed);
module.exports.pastDate = pastDate;

if (require.main === module) {
  if (process.env.NODE_ENV === 'production') {
    console.error('Seed production орчинд ажиллахгүй. Анхны админыг npm run create-admin-аар үүсгэнэ үү.');
    process.exit(1);
  }
  module.exports()
    .then(({ skipped, missing }) => {
      if (skipped) return console.log('Санд бөх бүртгэлтэй байна. Юу ч нэмсэнгүй.');
      if (missing.length) console.log(`${missing.length} зураг олдсонгүй (reference/images). Тэдгээр бөх зураггүй орлоо.`);
      return console.log('Demo өгөгдөл орлоо. Нууц үг: .env-ийн ADMIN_PASSWORD, DEMO_PASSWORD.');
    })
    .catch((err) => {
      const noSchema = ['42P01', '42703'].includes(err.original?.code);
      console.error('Seed алдаа:', noSchema ? 'хүснэгтийн бүтэц бэлэн биш байна. Эхлээд npm run migrate ажиллуулна уу.' : err.message);
      process.exitCode = 1;
    })
    .finally(() => db.sequelize.close());
}
