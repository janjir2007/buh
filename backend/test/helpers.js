// Тестийн файл бүр өөрийн buh_test_<файл> сантай тул зэрэг ажиллана. .env-ийн DB_NAME-ийг дарж бичнэ.
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const FILE = path.basename(process.argv[1] || 'x').replace(/\.test\.js$/, '').toLowerCase().replace(/[^a-z0-9]/g, '_');
const TEST_DB = `buh_test_${FILE}`;
process.env.DB_NAME = TEST_DB;
process.env.NODE_ENV = 'test';
// X-Forwarded-For-оор IP солих: хязгаарлалтыг тест бүрт тусад нь шалгана
process.env.TRUST_PROXY = '1';
process.env.UPLOAD_DIR = path.join(os.tmpdir(), TEST_DB, 'uploads');
process.env.PRIVATE_DIR = path.join(os.tmpdir(), TEST_DB, 'private');
process.env.JWT_SECRET ||= crypto.randomBytes(32).toString('hex');

const createDatabase = require('../src/createDb');
const db = require('../src/models');
const migrate = require('../src/migrate');
const bracket = require('../src/services/bracket');
const app = require('../src/app');
const { clock, today, addDays } = require('../src/services/dates');
const demo = require('../src/data/demo-data.json');

if (db.sequelize.config.database !== TEST_DB) throw new Error(`Тест зөвхөн ${TEST_DB} дээр ажиллана.`);

let server;
let base;
let seq = 0;
const nextIp = () => `10.0.${(seq >> 8) & 255}.${(seq++ & 255) + 1}`;
const nextPhone = () => String(80000000 + (seq++));

async function setup() {
  await createDatabase(TEST_DB);
  await migrate({ force: true });
  await new Promise((resolve) => { server = app.listen(0, '127.0.0.1', resolve); });
  base = `http://127.0.0.1:${server.address().port}`;
}

async function teardown() {
  await new Promise((resolve) => server.close(resolve));
  await db.sequelize.close();
}

// file: { name, buffer, fields } бол multipart-аар илгээнэ
async function api(method, url, { token, body, file, ip = nextIp() } = {}) {
  const headers = { 'X-Forwarded-For': ip };
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (file) {
    payload = new FormData();
    for (const [k, v] of Object.entries(body || {})) payload.append(k, String(v));
    payload.append('image', new Blob([file.buffer]), file.name || 'x.jpg');
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(base + url, { method, headers, body: payload });
  const buffer = Buffer.from(await res.arrayBuffer());
  let data = buffer;
  try { data = JSON.parse(buffer.toString()); } catch { /* зураг г.м */ }
  return { status: res.status, body: data, headers: res.headers };
}

const at = (iso) => { clock.now = () => new Date(iso); };
const realTime = () => { clock.now = () => new Date(); };

let rule;
async function pointRule() {
  rule ??= await db.PointRule.create(demo.pointRules[0]);
  return rule;
}

let wrestlerSeq = 0;
const wrestler = (fields = {}) => db.Wrestler.create({ name: `Бөх ${++wrestlerSeq}`, aimag: 'Төв', ...fields });
const wrestlers = (n) => Promise.all(Array.from({ length: n }, () => wrestler()));

// n бөхийн зөвшөөрсөн бүртгэлтэй тэмцээн
async function tournament({ n = 0, status = 'closed', ...fields } = {}) {
  const t = await db.Tournament.create({
    name: 'Тест цом', date: today(), location: 'Танхим', size: 64, pointRuleId: (await pointRule()).id, status, ...fields,
  });
  const list = await wrestlers(n);
  await db.Entry.bulkCreate(list.map((w) => ({ tournamentId: t.id, wrestlerId: w.id, status: 'approved' })));
  return { t, list };
}

// Сугалаа + эхлүүлэх (1-р даваа баталгаажна)
async function begin(id, { seed } = {}) {
  await bracket.draw(id, { seed });
  return bracket.start(id);
}

async function adminRow(role = 'owner') {
  const a = db.Admin.build({ username: `${role}${++seq}`, name: `Тест ${role}`, role });
  await a.setPassword('test-password-1');
  return a.save();
}

const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 1)]);

module.exports = {
  setup, teardown, api, at, realTime, db, demo, today, addDays, nextIp, nextPhone,
  begin, pointRule, wrestler, wrestlers, tournament, adminRow, JPG, base: () => base,
};

// ---- Алтан цом. Бүх нэр зохиомол. ----
const teams = require('../src/services/altanTeams');

// count багтай улирал: баг бүр members бөхтэй, эхнийх нь ахлагч
async function season({ count = 2, members = 8, start = true, ...fields } = {}) {
  const s = await teams.createSeason({ name: `Улирал ${++seq}`, rounds: 7, ...fields });
  const entries = [];
  for (let i = 0; i < count; i++) {
    const entry = await teams.addTeam(s.id, { name: `Баг ${++seq}`, letters: 'ББ', color: '#112233' });
    const list = await wrestlers(members);
    if (members) await teams.setMembers(entry.id, { wrestlerIds: list.map((w) => w.id), captainId: list[0].id });
    entries.push({ id: entry.id, teamId: entry.teamId, ids: list.map((w) => w.id) });
  }
  if (start) await teams.startSeason(s.id);
  return { s: await s.reload(), entries };
}

Object.assign(module.exports, { season });
