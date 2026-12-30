// TestFlight, танилцуулгад зориулсан 2 туршилтын акаунт. Бөхтэй (seed, импорт) санд ажиллана, бусад өгөгдөлд хүрэхгүй.
// Хэрэглээ: npm run demo-accounts            үүсгэнэ, дахин ажиллуулахад дутууг нь нөхнө
//           npm run demo-accounts -- --remove устгана
require('./config/env');
const { Op } = require('sequelize');
const {
  sequelize, Entry, Follow, Match, NaadamResult, PointEntry, ProfileChange, RoleRequest, SeasonRecord, SmsCode, TeamBout, TeamMember, Title,
  TitleRequest, User, Wrestler, WrestlerTitle,
} = require('./models');
const { checkPassword } = require('./services/auth');
const { removePrivate, removePublic } = require('./services/files');
const { MIN_PASSWORD } = require('./services/validate');

const FAN = { phone: '00000001', name: 'Демо үзэгч' };
const BUKH = { phone: '00000002', name: 'Демо бөх' };
const PHONES = [FAN.phone, BUKH.phone];
const FOLLOWS = 3;

// Зохиомол бөхийг эдгээрээр нь танина: бөх өөрөө апп-аас өөрчилж чадахгүй хоёр талбар
const IDENTITY = { name: 'Д.Демобөх', birthDate: '2000-01-01' };
const PROFILE = { aimag: 'Төв', sum: 'Зуунмод', club: 'Демо дэвжээ', height: 182, weight: 105 };
// Он тогтмол: дараа жил дахин ажиллуулахад шинэ мөр нэмэгдэхгүй. Сүүлийнх нь одоогийн цол.
const TITLES = [
  { year: 2019, name: 'Сумын заан', naadam: 'Сумын наадам' },
  { year: 2022, name: 'Аймгийн заан', naadam: 'Аймгийн наадам' },
  { year: 2024, name: 'Аймгийн арслан', naadam: 'Аймгийн наадам' },
];
const SEASON = { year: 2026, wins: 24, losses: 11 };
const NAADAM = [{ year: 2024, rounds: 2 }, { year: 2025, rounds: 3 }, { year: 2026, rounds: 4 }];

function demoPassword() {
  const value = process.env.DEMO_PASSWORD;
  if (!value) throw new Error('DEMO_PASSWORD тохируулаагүй байна. backend/.env файлд утга өгнө үү.');
  // bcrypt 72 байтаас цааш тоохгүй
  if (value.length < MIN_PASSWORD || Buffer.byteLength(value) > 72) {
    throw new Error(`DEMO_PASSWORD ${MIN_PASSWORD}-72 тэмдэгт байна (кирилл үсэг 2-т тооцогдоно).`);
  }
  return value;
}

const isDemo = (w) => w.name === IDENTITY.name && w.birthDate === IDENTITY.birthDate;

// Нууц үг таарч байвал хөндөхгүй: солигдмогц tokenVersion нэмэгдэж, нэвтэрсэн утаснууд гарна
async function saveUser({ phone, name }, password, transaction) {
  const user = await User.findOne({ where: { phone }, lock: transaction.LOCK.UPDATE, transaction }) ?? User.build({ phone });
  user.name = name;
  if (!await checkPassword(user, password)) await user.setPassword(password);
  return user.save({ transaction });
}

// Нууц үг нь олон хүнд мэдэгдэх акаунт жинхэнэ бөхийн эрхтэй байж болохгүй
async function assertNoRealWrestler(user, transaction) {
  const w = await Wrestler.findOne({ where: { userId: user.id }, transaction });
  if (w && (user.phone !== BUKH.phone || !isDemo(w))) {
    throw new Error(`${user.phone} акаунт «${w.name}» (№${w.id}) бөхтэй холбогдсон байна. Админаас холбоосыг нь салгаад дахин ажиллуулна уу.`);
  }
}

async function findWrestler(transaction) {
  const w = await Wrestler.findOne({ where: IDENTITY, order: [['id', 'ASC']], lock: transaction.LOCK.UPDATE, transaction });
  const owner = w?.userId && await User.findByPk(w.userId, { transaction });
  if (owner && owner.phone !== BUKH.phone) {
    throw new Error(`«${w.name}» (№${w.id}) бөх өөр хэрэглэгчтэй холбогдсон байна. Админаас холбоосыг нь салгаад дахин ажиллуулна уу.`);
  }
  return w;
}

// Байгаа мөрийг дарж бичихгүй, дутууг нь л нөхнө
async function saveWrestler(user, transaction) {
  const rows = await Title.findAll({ where: { name: TITLES.map((t) => t.name) }, transaction });
  const titleId = Object.fromEntries(rows.map((t) => [t.name, t.id]));
  const missing = TITLES.filter((t) => !titleId[t.name]).map((t) => t.name);
  if (missing.length) throw new Error(`Цол олдсонгүй: ${missing.join(', ')}. Эхлээд seed эсвэл импорт ажиллуулна уу.`);

  const w = await findWrestler(transaction) ?? Wrestler.build({ ...IDENTITY, ...PROFILE });
  w.userId = user.id;
  w.titleId ??= titleId[TITLES.at(-1).name];
  await w.save({ transaction });

  const add = (Model, list) => Model.bulkCreate(list.map((row) => ({ ...row, wrestlerId: w.id })), { ignoreDuplicates: true, transaction });
  await add(WrestlerTitle, TITLES.map(({ year, name, naadam }) => ({ year, naadam, titleId: titleId[name] })));
  await add(SeasonRecord, [SEASON]);
  await add(NaadamResult, NAADAM);
  return w;
}

// Хамгийн өндөр цолтой бөхчүүдээр 3 хүртэл нөхнө
async function saveFollows(user, demoWrestlerId, transaction) {
  const followed = (await Follow.findAll({ where: { userId: user.id }, transaction })).map((f) => f.wrestlerId);
  if (followed.length >= FOLLOWS) return;
  const top = await Wrestler.findAll({
    where: { id: { [Op.notIn]: [demoWrestlerId, ...followed] } },
    include: ['title'],
    order: [['title', 'order', 'DESC NULLS LAST'], ['id', 'ASC']],
    limit: FOLLOWS - followed.length,
    transaction,
  });
  await Follow.bulkCreate(top.map((w) => ({ userId: user.id, wrestlerId: w.id })), { ignoreDuplicates: true, transaction });
}

async function create() {
  const password = demoPassword();
  return sequelize.transaction(async (transaction) => {
    const fan = await saveUser(FAN, password, transaction);
    const bukh = await saveUser(BUKH, password, transaction);
    for (const user of [fan, bukh]) await assertNoRealWrestler(user, transaction);
    const wrestler = await saveWrestler(bukh, transaction);
    await saveFollows(fan, wrestler.id, transaction);
    return { wrestlerId: wrestler.id };
  });
}

// Барилдсан, оноотой бөх үлдэнэ: тэмцээний дүн, чансаа эвдэрнэ. Файлыг transaction амжилттай болсны дараа устгана.
async function remove() {
  const { photos, images, ...result } = await sequelize.transaction(async (transaction) => {
    const users = await User.findAll({ where: { phone: PHONES }, transaction });
    const userId = users.map((u) => u.id);
    const w = await findWrestler(transaction);
    const requests = await RoleRequest.findAll({ where: { userId }, transaction });
    let images = [];
    let kept = false;
    if (w) {
      const { id } = w;
      kept = await Match.count({ where: { [Op.or]: [{ redId: id }, { blueId: id }] }, transaction }) > 0
        || await PointEntry.count({ where: { wrestlerId: id }, transaction }) > 0
        || await TeamMember.count({ where: { wrestlerId: id }, transaction }) > 0
        || await TeamBout.count({ where: { [Op.or]: [{ homeId: id }, { awayId: id }] }, transaction }) > 0;
      if (kept) {
        // Утасны дугаар үлдэхгүй (DELETE /me-тэй ижил)
        await ProfileChange.destroy({ where: { wrestlerId: id, field: 'phone' }, transaction });
      } else {
        requests.push(...await TitleRequest.findAll({ where: { wrestlerId: id }, transaction }));
        images = [w.photo, w.cutout];
        await Entry.destroy({ where: { wrestlerId: id }, transaction });
        await w.destroy({ transaction });
      }
    }
    await SmsCode.destroy({ where: { phone: PHONES }, transaction });
    await User.destroy({ where: { id: userId }, transaction });
    return { photos: requests.map((r) => r.photo), images, accounts: users.length, wrestler: !w ? 'none' : kept ? 'kept' : 'deleted' };
  });
  await Promise.all([...photos.map(removePrivate), ...images.map(removePublic)]);
  return result;
}

module.exports = { create, remove, FAN, BUKH, IDENTITY };

async function main() {
  const args = process.argv.slice(2);
  if (args.some((a) => a !== '--remove')) throw new Error('Хэрэглээ: npm run demo-accounts [-- --remove]');
  if (!args.length) {
    const { wrestlerId } = await create();
    console.log(`Туршилтын акаунт бэлэн. Үзэгч ${FAN.phone}, бөх ${BUKH.phone} («${IDENTITY.name}», №${wrestlerId}). Нууц үг: .env-ийн DEMO_PASSWORD.`);
    return;
  }
  const { accounts, wrestler } = await remove();
  const note = {
    none: 'Зохиомол бөх байсангүй.', deleted: 'Зохиомол бөх устлаа.', kept: 'Зохиомол бөх барилдсан эсвэл оноотой тул үлдлээ.',
  };
  console.log(`${accounts} туршилтын акаунт устлаа. ${note[wrestler]}`);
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
