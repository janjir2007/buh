// 4 төрлийн хүсэлт: илгээх, болих, батлах, татгалзах.
const { Entry, Match, ProfileChange, RoleRequest, Title, TitleRequest, User, Wrestler, WrestlerTitle } = require('../models');
const { lockTournament } = require('./bracket');
const { clock, today } = require('./dates');
const { bad, conflict, notFound } = require('./errors');
const { validate } = require('./validate');
const { registrationState } = require('./views');
const audit = require('./audit');
const tx = require('./tx');

const approvedCount = (tournamentId, transaction) => Entry.count({ where: { tournamentId, status: 'approved' }, transaction });

async function assertNotDrawn(tournamentId, transaction) {
  if (await Match.count({ where: { tournamentId }, transaction })) throw conflict('Оноолт хийгдсэн тул өөрчлөх боломжгүй.');
}

/* ---------- Илгээх ---------- */

function submitEntry(wrestlerId, tournamentId) {
  return tx(null, async (transaction) => {
    const t = await lockTournament(tournamentId, transaction);
    if (t.status === 'draft') throw notFound('Тэмцээн олдсонгүй.');
    const state = registrationState(t);
    if (state !== 'open') throw conflict(state === 'opens_later' ? 'Бүртгэл хараахан нээгдээгүй байна.' : 'Бүртгэл хаагдсан байна.');
    if (await Entry.count({ where: { tournamentId, wrestlerId, status: ['pending', 'approved'] }, transaction })) {
      throw conflict('Та энэ тэмцээнд аль хэдийн хүсэлт илгээсэн байна.');
    }
    if (await approvedCount(tournamentId, transaction) >= t.size) throw conflict('Бөхийн тоо дүүрсэн байна.');
    return Entry.create({ tournamentId, wrestlerId }, { transaction });
  });
}

// Өөрөө болих: оноолт хийгдэх хүртэл
function cancelEntry(wrestlerId, tournamentId) {
  return tx(null, async (transaction) => {
    const t = await lockTournament(tournamentId, transaction);
    const entry = await Entry.findOne({ where: { tournamentId, wrestlerId, status: ['pending', 'approved'] }, transaction });
    if (!entry) throw notFound('Танд болих хүсэлт алга.');
    if (!['registration', 'closed'].includes(t.status)) throw conflict('Тэмцээн эхэлсэн тул болих боломжгүй.');
    await assertNotDrawn(tournamentId, transaction);
    await entry.destroy({ transaction });
  });
}

async function assertNoRole(userId, transaction) {
  if (await Wrestler.count({ where: { userId }, transaction })) throw conflict('Таны бөхийн эрх аль хэдийн нээгдсэн байна.');
}

async function submitRole(userId, data, savePhoto) {
  await assertNoRole(userId);
  if (await RoleRequest.count({ where: { userId, status: 'pending' } })) throw conflict('Таны хүсэлтийг холбоо шалгаж байна.');
  return savePhoto((photo) => RoleRequest.create({ ...data, userId, photo }));
}

async function submitTitle(wrestlerId, data, savePhoto) {
  if (!await Title.findByPk(data.titleId)) throw bad('Цол буруу байна.');
  if (data.year > Number(today().slice(0, 4))) throw bad('Авсан он ирээдүйд байж болохгүй.');
  const where = { wrestlerId, titleId: data.titleId };
  if (await WrestlerTitle.count({ where })) throw conflict('Энэ цол танд аль хэдийн бүртгэлтэй байна.');
  if (await TitleRequest.count({ where: { ...where, status: 'pending' } })) throw conflict('Энэ цолны хүсэлтийг холбоо шалгаж байна.');
  return savePhoto((photo) => TitleRequest.create({ ...data, wrestlerId, photo }));
}

const FIELD_RULES = {
  weight: { label: 'Жин', type: 'int', required: true, min: 40, max: 300 },
  height: { label: 'Өндөр', type: 'int', required: true, min: 120, max: 230 },
  aimag: { label: 'Аймаг', required: true, max: 100 },
  sum: { label: 'Сум', required: true, max: 100 },
  club: { label: 'Дэвжээ', required: true, max: 100 },
  phone: { label: 'Утас', type: 'phone', required: true },
};

const assertPhoneFree = async (phone, transaction) => {
  if (await User.count({ where: { phone }, transaction })) throw conflict('Энэ утасны дугаар бүртгэлтэй байна.');
};

async function submitProfileChange(wrestler, user, body) {
  const { field } = validate(body, { field: { label: 'Талбар', required: true, enum: Object.keys(FIELD_RULES) } });
  const { value } = validate(body, { value: FIELD_RULES[field] });
  const old = String((field === 'phone' ? user.phone : wrestler[field]) ?? '');
  if (old === String(value)) throw bad('Шинэ утга одоогийнхтой ижил байна.');
  if (await ProfileChange.count({ where: { wrestlerId: wrestler.id, field, status: 'pending' } })) {
    throw conflict('Энэ мэдээллийг засах хүсэлт хянагдаж байна.');
  }
  if (field === 'phone') await assertPhoneFree(value);
  return ProfileChange.create({ wrestlerId: wrestler.id, field, oldValue: old, newValue: String(value) });
}

/* ---------- Шийдэх ---------- */

async function lockWrestler(id, transaction) {
  const w = await Wrestler.findByPk(id, { lock: transaction.LOCK.UPDATE, transaction });
  if (!w) throw notFound('Бөх олдсонгүй.');
  return w;
}

// Төрөл бүр: Model, approve (мөр түгжээтэй үед ажиллана), before (түүнээс өмнө авах түгжээ)
const TYPES = {
  entries: {
    Model: Entry,
    before: (entry, transaction) => lockTournament(entry.tournamentId, transaction),
    async approve(entry, { transaction, locked: t }) {
      // Бүртгэл хаагдсаны дараа ч үлдсэн хүсэлтийг оноолт хүртэл шийдэж болно
      if (!['registration', 'closed'].includes(t.status)) throw conflict('Тэмцээний бүртгэл дууссан байна.');
      await assertNotDrawn(t.id, transaction);
      if (await approvedCount(t.id, transaction) >= t.size) throw conflict('Бөхийн тоо дүүрсэн байна.');
    },
  },
  roles: {
    Model: RoleRequest,
    // options.wrestlerId: бүртгэлтэй бөхтэй холбоно. options.create: шинэ бөх үүсгэнэ.
    async approve(request, { transaction, options }) {
      await assertNoRole(request.userId, transaction);
      let w;
      if (options.wrestlerId) {
        w = await lockWrestler(options.wrestlerId, transaction);
        if (w.userId) throw conflict('Энэ бөх өөр хэрэглэгчтэй холбогдсон байна.');
        await w.update({ userId: request.userId }, { transaction });
      } else if (options.create) {
        if (options.titleId && !await Title.findByPk(options.titleId, { transaction })) throw bad('Цол буруу байна.');
        w = await Wrestler.create({
          name: request.name, aimag: request.aimag, titleId: options.titleId ?? null, userId: request.userId,
        }, { transaction });
      } else throw bad('Холбох бөхөө сонгоно уу.');
      request.wrestlerId = w.id;
    },
  },
  titles: {
    Model: TitleRequest,
    async approve(request, { transaction }) {
      const w = await lockWrestler(request.wrestlerId, transaction);
      const { titleId, year, naadam } = request;
      await WrestlerTitle.create({ wrestlerId: w.id, titleId, year, naadam }, { transaction });
      const [current, next] = await Promise.all([w.titleId, titleId].map((id) => id && Title.findByPk(id, { transaction })));
      // Хуучин (доод) цолоо сүүлд мэдүүлбэл одоогийн цол буурахгүй
      if (!current || next.order > current.order) await w.update({ titleId }, { transaction });
    },
  },
  profiles: {
    Model: ProfileChange,
    async approve(change, { transaction }) {
      const w = await lockWrestler(change.wrestlerId, transaction);
      const { field, newValue } = change;
      if (field === 'phone') {
        const user = w.userId && await User.findByPk(w.userId, { transaction });
        if (!user) throw conflict('Бөх апп-ын хэрэглэгчтэй холбогдоогүй байна.');
        await assertPhoneFree(newValue, transaction);
        await user.update({ phone: newValue }, { transaction });
      } else {
        await w.update({ [field]: FIELD_RULES[field].type === 'int' ? Number(newValue) : newValue }, { transaction });
      }
    },
  },
};

async function decide(type, id, { approve, reason = '', admin, options = {} }) {
  const { Model, before, approve: apply } = TYPES[type];
  if (!approve && !reason) throw bad('Татгалзах шалтгаанаа бичнэ үү.');
  const found = await Model.findByPk(id);
  if (!found) throw notFound('Хүсэлт олдсонгүй.');
  return tx(null, async (transaction) => {
    const locked = before && await before(found, transaction);
    const request = await Model.findByPk(id, { lock: transaction.LOCK.UPDATE, transaction });
    if (!request) throw notFound('Хүсэлт олдсонгүй.');
    if (request.status !== 'pending') throw conflict('Энэ хүсэлтийг аль хэдийн шийдсэн байна.');
    if (approve) await apply(request, { transaction, options, locked });
    await request.update({
      status: approve ? 'approved' : 'rejected', reason: approve ? '' : reason, decidedAt: clock.now(), decidedById: admin?.id ?? null,
    }, { transaction });
    await audit(admin, approve ? 'approve' : 'reject', type, id, {}, transaction);
    return request;
  });
}

module.exports = {
  TYPES, FIELD_RULES, approvedCount, submitEntry, cancelEntry, submitRole, submitTitle, submitProfileChange, decide,
};
