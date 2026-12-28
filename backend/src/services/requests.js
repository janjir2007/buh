// 4 төрлийн хүсэлт: илгээх, болих, батлах, татгалзах.
const { Entry, Match, ProfileChange, RoleRequest, Title, TitleRequest, User, Wrestler, WrestlerTitle } = require('../models');
const { lockTournament } = require('./bracket');
const { confirmPassword, currentRule } = require('./auth');
const { clock, today } = require('./dates');
const { ApiError, bad, conflict, notFound } = require('./errors');
const { useCode } = require('./sms');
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

// Оноолт хийгдэхээс өмнөх тэмцээнүүд: бөх бүртгэлээ өөрөө болиулж болно
async function cancellable(tournaments) {
  const ids = tournaments.filter((t) => ['registration', 'closed'].includes(t.status)).map((t) => t.id);
  const drawn = await Match.findAll({ where: { tournamentId: ids }, attributes: ['tournamentId'], group: ['tournamentId'], raw: true });
  return new Set(ids.filter((id) => !drawn.some((m) => m.tournamentId === id)));
}

// Өөрөө болих: оноолт хийгдэх хүртэл. seen: апп дээр харагдаж байсан төлөв. Энэ хооронд зөвшөөрсөн бол асуулгүй хасахгүй.
function cancelEntry(wrestlerId, tournamentId, seen) {
  return tx(null, async (transaction) => {
    const t = await lockTournament(tournamentId, transaction);
    const entry = await Entry.findOne({ where: { tournamentId, wrestlerId, status: ['pending', 'approved'] }, transaction });
    if (!entry) throw notFound('Танд болих хүсэлт алга.');
    if (!['registration', 'closed'].includes(t.status)) throw conflict('Тэмцээн эхэлсэн тул болих боломжгүй. Холбоонд хандана уу.');
    if (await Match.count({ where: { tournamentId }, transaction })) throw conflict('Оноолт хийгдсэн тул болих боломжгүй. Холбоонд хандана уу.');
    if (seen && seen !== entry.status) throw conflict('Таны бүртгэл өөрчлөгдсөн байна. Шалгаад дахин оролдоно уу.');
    // Зөвшөөрсөн бөх жагсаалтаас алга болоход ажилтан учрыг нь олно
    if (entry.status === 'approved') await audit(null, 'entry_cancel', 'tournament', tournamentId, { wrestlerId }, transaction);
    await entry.destroy({ transaction });
  });
}

/* ---------- Ажилтан шууд нэмэх, хасах ---------- */

// Бүртгэлийн үед эсвэл хаагдсаны дараа, оноолт хүртэл
async function assertEditable(t, transaction) {
  if (!['registration', 'closed'].includes(t.status)) throw conflict('Тэмцээний одоогийн төлөвт бөх нэмэх, хасах боломжгүй.');
  await assertNotDrawn(t.id, transaction);
}

// Аппгүй бөхийг ч нэмнэ. Хүлээгдэж буй хүсэлттэй бол түүнийг нь батална.
// Нэг нь ч болохгүй бол нэгийг ч нэмэхгүй, болохгүй бөх бүрийг шалтгаантай нь буцаана.
function addEntries(tournamentId, wrestlerIds, admin) {
  return tx(null, async (transaction) => {
    const t = await lockTournament(tournamentId, transaction);
    await assertEditable(t, transaction);
    const wrestlers = new Map((await Wrestler.findAll({ where: { id: wrestlerIds }, transaction })).map((w) => [w.id, w]));
    const active = await Entry.findAll({
      where: { tournamentId, status: ['pending', 'approved'] }, lock: transaction.LOCK.UPDATE, transaction,
    });
    let free = t.size - active.filter((e) => e.status === 'approved').length;

    const errors = [];
    const pending = [];
    const fresh = [];
    for (const id of wrestlerIds) {
      const entry = active.find((e) => e.wrestlerId === id);
      const fail = (reason) => errors.push({ wrestlerId: id, name: wrestlers.get(id)?.name ?? null, reason });
      if (!wrestlers.has(id)) fail('Бөх олдсонгүй.');
      else if (entry?.status === 'approved') fail('Энэ тэмцээнд аль хэдийн орсон байна.');
      else if (free <= 0) fail('Бөхийн тоо дүүрсэн байна.');
      else {
        free -= 1;
        if (entry) pending.push(entry);
        else fresh.push(id);
      }
    }
    if (errors.length) {
      const list = errors.slice(0, 5).map((e) => `${e.name ?? `№${e.wrestlerId}`}: ${e.reason}`).join(' ');
      const more = errors.length > 5 ? ` Өөр ${errors.length - 5} бөх.` : '';
      throw new ApiError(errors.some((e) => !e.name) ? 404 : 409, `Нэг ч бөх нэмээгүй. ${list}${more}`, errors);
    }

    const decision = { status: 'approved', decidedAt: clock.now(), decidedById: admin?.id ?? null };
    for (const entry of pending) await entry.update(decision, { transaction });
    await Entry.bulkCreate(fresh.map((wrestlerId) => ({ tournamentId, wrestlerId, ...decision })), { transaction });
    await audit(admin, 'entry_add', 'tournament', tournamentId, {
      wrestlerIds, approvedRequests: pending.map((e) => e.id),
    }, transaction);
  });
}

// Бичлэг, шалтгаан үлдэнэ: бөх аппаасаа харна. Дараа нь дахин нэмж болно (шинэ бичлэг).
function withdrawEntry(tournamentId, wrestlerId, reason, admin) {
  return tx(null, async (transaction) => {
    const t = await lockTournament(tournamentId, transaction);
    await assertEditable(t, transaction);
    const entry = await Entry.findOne({
      where: { tournamentId, wrestlerId, status: ['pending', 'approved'] }, lock: transaction.LOCK.UPDATE, transaction,
    });
    if (!entry) throw notFound('Энэ бөх тэмцээнд ороогүй байна.');
    if (entry.status === 'pending') throw conflict('Энэ бөхийн хүсэлт хүлээгдэж байна. Хүсэлтүүд хэсгээс татгалзана уу.');
    await entry.update({ status: 'withdrawn', reason, decidedAt: clock.now(), decidedById: admin?.id ?? null }, { transaction });
    await audit(admin, 'entry_withdraw', 'tournament', tournamentId, { wrestlerId, reason }, transaction);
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

async function assertTitleData({ titleId, year }) {
  if (!await Title.findByPk(titleId)) throw bad('Цол буруу байна.');
  if (year > Number(today().slice(0, 4))) throw bad('Авсан он ирээдүйд байж болохгүй.');
}

// Ажилтан цолны түүхийг засах (буруу баталснаа залруулах)
async function addTitle(wrestlerId, data, admin) {
  await assertTitleData(data);
  return tx(null, async (transaction) => {
    const w = await lockWrestler(wrestlerId, transaction);
    await grantTitle(w, data, transaction);
    await audit(admin, 'title_add', 'wrestler', wrestlerId, data, transaction);
  });
}
// Одоогийн цолыг өөрчлөхгүй: ажилтан шалгаад өөрөө сонгоно (PUT wrestlers/:id)
function removeTitle(wrestlerId, id, admin) {
  return tx(null, async (transaction) => {
    await lockWrestler(wrestlerId, transaction);
    const row = await WrestlerTitle.findOne({ where: { id, wrestlerId }, transaction });
    if (!row) throw notFound('Цолны бичлэг олдсонгүй.');
    const { titleId, year, naadam } = row;
    await row.destroy({ transaction });
    await audit(admin, 'title_delete', 'wrestler', wrestlerId, { titleId, year, naadam }, transaction);
  });
}

async function submitTitle(wrestlerId, data, savePhoto) {
  await assertTitleData(data);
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

// { field, value } эсвэл { changes: [{ field, value }] }
const changesOf = (body) => (body?.changes === undefined ? [body] : body.changes);
// Хүсэлт доторх шинэ утасны дугаар, байхгүй бол undefined
const phoneIn = (body) => {
  const list = changesOf(body);
  const row = Array.isArray(list) && list.find((c) => c?.field === 'phone');
  return row ? row.value ?? '' : undefined;
};

// Шинэ дугаар руу код илгээхээс өмнө: мессеж мөнгөтэй, буруу дугаар руу илгээхгүй
async function assertPhoneChange(wrestler, user, phone) {
  if (user.phone === phone) throw bad('Шинэ утга одоогийнхтой ижил байна.');
  if (await ProfileChange.count({ where: { wrestlerId: wrestler.id, field: 'phone', status: 'pending' } })) throw conflict('Энэ мэдээллийг засах хүсэлт хянагдаж байна.');
  await assertPhoneFree(phone);
}

// verifiedPhone: энэ transaction-д кодоор баталгаажсан дугаар. Түүнгүй бол утасны хүсэлт үүсэхгүй.
async function submitProfileChange(wrestler, user, body, transaction, verifiedPhone = null) {
  const { field } = validate(body, { field: { label: 'Талбар', required: true, enum: Object.keys(FIELD_RULES) } });
  const { value } = validate(body, { value: FIELD_RULES[field] });
  const old = String((field === 'phone' ? user.phone : wrestler[field]) ?? '');
  if (field === 'phone' && value !== verifiedPhone) throw bad('Шинэ дугаараа мессежийн кодоор баталгаажуулна уу.');
  if (old === String(value)) throw bad('Шинэ утга одоогийнхтой ижил байна.');
  if (await ProfileChange.count({ where: { wrestlerId: wrestler.id, field, status: 'pending' }, transaction })) {
    throw conflict('Энэ мэдээллийг засах хүсэлт хянагдаж байна.');
  }
  if (field === 'phone') await assertPhoneFree(value, transaction);
  return ProfileChange.create({ wrestlerId: wrestler.id, field, oldValue: old, newValue: String(value), verifiedUserId: field === 'phone' ? user.id : null }, { transaction });
}

// Хэдэн талбарыг хамт (нутаг = аймаг, сум): бүгд эсвэл юу ч биш
async function submitProfileChanges(wrestlerId, user, body) {
  const changes = changesOf(body);
  if (!Array.isArray(changes) || !changes.length || changes.length > Object.keys(FIELD_RULES).length) throw bad('Илгээсэн мэдээлэл буруу байна.');
  if (new Set(changes.map((c) => c?.field)).size !== changes.length) throw bad('Нэг мэдээллийг хоёр удаа илгээсэн байна.');
  const save = (verified) => async (transaction) => {
    const w = await lockWrestler(wrestlerId, transaction);
    const rows = [];
    for (const c of changes) rows.push(await submitProfileChange(w, user, c, transaction, verified));
    return rows;
  };
  if (phoneIn(body) === undefined) return tx(null, save());
  // Утас: одоогийн нууц үг, шинэ дугаарт очсон код. Аль нэг нь буруу бол юу ч хадгалахгүй.
  const { phone } = validate({ phone: phoneIn(body) }, { phone: FIELD_RULES.phone });
  if (user.passwordHash) await confirmPassword(user, validate(body, { password: currentRule }).password);
  const { code } = validate(body, { code: { label: 'Код', required: true, max: 10 } });
  return useCode(phone, 'phone', code, save(phone));
}

// Талбар (key) бүрийн сүүлийн хүсэлт. Татгалзсаныг сар харуулна. rows: шинэ нь эхэндээ.
const NOTICE = 30 * 24 * 3600 * 1000;
function latestRequests(rows, key) {
  const seen = new Set();
  return rows.filter((r) => !seen.has(r[key]) && seen.add(r[key])).filter((r) => r.status === 'pending'
    || (r.status === 'rejected' && clock.now() - r.decidedAt < NOTICE));
}

/* ---------- Шийдэх ---------- */

async function lockWrestler(id, transaction) {
  const w = await Wrestler.findByPk(id, { lock: transaction.LOCK.UPDATE, transaction });
  if (!w) throw notFound('Бөх олдсонгүй.');
  return w;
}

// Цолны түүхэнд нэмнэ. Хуучин (доод) цолыг сүүлд нэмбэл одоогийн цол буурахгүй.
async function grantTitle(w, { titleId, year, naadam }, transaction) {
  const row = await WrestlerTitle.create({ wrestlerId: w.id, titleId, year, naadam }, { transaction });
  const [current, next] = await Promise.all([w.titleId, titleId].map((id) => id && Title.findByPk(id, { transaction })));
  if (!current || next.order > current.order) await w.update({ titleId }, { transaction });
  return row;
}

// Одоо холбоотой байгаа хэрэглэгч нь өөрөө кодоор баталсан эсэх
const phoneVerified = (change, wrestler) => change.verifiedUserId !== null && change.verifiedUserId === wrestler.userId;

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
      await grantTitle(w, { titleId, year, naadam }, transaction);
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
        // Дугаарын эзэн нууц үг сэргээж нэвтэрч чаддаг тул баталгаажаагүй дугаарыг хэзээ ч тавихгүй
        if (!phoneVerified(change, w)) throw conflict('Шинэ дугаарыг мессежийн кодоор баталгаажуулаагүй тул зөвшөөрөх боломжгүй. Татгалзвал бөх апп-аас дахин илгээнэ.');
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
  TYPES, FIELD_RULES, approvedCount, submitEntry, cancellable, cancelEntry, addEntries, withdrawEntry, submitRole, submitTitle, addTitle, removeTitle, submitProfileChange, submitProfileChanges, assertPhoneChange, phoneIn, phoneVerified, latestRequests, NOTICE, decide,
};
