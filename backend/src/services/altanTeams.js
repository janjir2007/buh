// Алтан цом: улирал, баг, бүрэлдэхүүн, дасгалжуулагч. Уулзалт, барилдаан нь altan.js-д.
const { Op } = require('sequelize');
const { sequelize, Meeting, Season, Team, TeamBout, TeamCoach, TeamEntry, TeamMember, Wrestler } = require('../models');
const { clock } = require('./dates');
const { bad, conflict, notFound } = require('./errors');
const { validate } = require('./validate');
const { lockSeason } = require('./altan');
const audit = require('./audit');
const tx = require('./tx');

// ---- Улирал ----
const seasonSchema = {
  name: { label: 'Улирлын нэр', required: true, max: 60 },
  rounds: { label: 'Тойргийн тоо', type: 'int', required: true, min: 1, max: 60 },
  lineupSize: { label: 'Уулзалтад барилдах бөх', type: 'int', min: 1, max: 15 },
  squadSize: { label: 'Багийн бөхийн тоо', type: 'int', min: 1, max: 40 },
  playoffTeams: { label: 'Шигшээд гарах баг', type: 'int', min: 1, max: 32 },
};

function checkSettings(s) {
  // Тэгш бол барилдааны тоо тэгш болж, уулзалт тэнцэж болно
  if (s.lineupSize % 2 === 0) throw bad('Уулзалтад барилдах бөхийн тоо сондгой байх ёстой: тэгш бол уулзалт тэнцэж болно.');
  if (s.squadSize < s.lineupSize) throw bad('Багийн бөхийн тоо уулзалтад барилдах бөхийн тооноос бага байж болохгүй.');
}

function createSeason(body, { admin, transaction: outer } = {}) {
  const season = Season.build(validate(body, seasonSchema));
  checkSettings(season);
  return tx(outer, async (transaction) => {
    await season.save({ transaction });
    await audit(admin, 'create', 'season', season.id, { name: season.name }, transaction);
    return season;
  });
}

function updateSeason(id, body, { admin, transaction: outer } = {}) {
  const data = validate(body, seasonSchema, { partial: true });
  return tx(outer, async (transaction) => {
    const season = await lockSeason(id, transaction);
    if (season.status === 'finished') throw conflict('Дууссан улирлыг засах боломжгүй.');
    season.set(data);
    const fields = season.changed() || [];
    // Дүрэм нь ялах оноо, байранд нөлөөлнө
    if (season.status === 'live' && fields.some((f) => f !== 'name')) throw conflict('Эхэлсэн улирлын зөвхөн нэрийг засна.');
    checkSettings(season);
    if (fields.includes('squadSize')) {
      const sizes = await TeamMember.count({ where: { seasonId: id }, group: ['teamEntryId'], transaction });
      if (sizes.some((s) => Number(s.count) > season.squadSize)) throw conflict('Аль нэг баг үүнээс олон бөхтэй байна.');
    }
    if (fields.includes('rounds') && await Meeting.max('round', { where: { seasonId: id, status: { [Op.ne]: 'cancelled' } }, transaction }) > season.rounds) {
      throw conflict('Үүнээс хойших тойрогт уулзалт товлосон байна.');
    }
    // Хуучин хэмжээгээр хийсэн бүрэлдэхүүн хүчингүй
    if (fields.includes('lineupSize')) {
      const meetings = await Meeting.findAll({ where: { seasonId: id }, attributes: ['id'], transaction });
      await TeamBout.destroy({ where: { meetingId: meetings.map((m) => m.id) }, transaction });
    }
    await season.save({ transaction });
    await audit(admin, 'update', 'season', id, { fields }, transaction);
    return season;
  });
}

const entriesOf = (seasonId, transaction) => TeamEntry.findAll({
  where: { seasonId }, include: ['team', 'members'], order: [['id', 'ASC']], transaction,
});

function startSeason(id, { admin, transaction: outer } = {}) {
  return tx(outer, async (transaction) => {
    // Хоёр өөр улирлыг зэрэг эхлүүлбэл нэг нь хүлээж, ойлгомжтой 409 авна (seasons_live_uq хамгийн сүүлчийн хамгаалалт)
    await sequelize.query("SELECT pg_advisory_xact_lock(hashtext('altan_season'))", { transaction });
    const season = await lockSeason(id, transaction);
    if (season.status !== 'draft') throw conflict('Улирал аль хэдийн эхэлсэн байна.');
    if (await Season.count({ where: { status: 'live' }, transaction })) throw conflict('Өөр улирал явагдаж байна. Эхлээд түүнийг дуусгана уу.');
    const entries = await entriesOf(id, transaction);
    if (entries.length < 2) throw conflict('Хамгийн багадаа 2 баг хэрэгтэй.');
    for (const { team, members } of entries) {
      if (members.length < season.lineupSize) throw conflict(`«${team.name}» баг ${season.lineupSize}-аас цөөн бөхтэй байна.`);
      if (members.filter((m) => m.captain).length !== 1) throw conflict(`«${team.name}» багийн ахлагчийг сонгоно уу.`);
    }
    await season.update({ status: 'live', startedAt: clock.now() }, { transaction });
    await audit(admin, 'start', 'season', id, {}, transaction);
    return season;
  });
}

function finishSeason(id, { admin, transaction: outer } = {}) {
  return tx(outer, async (transaction) => {
    const season = await lockSeason(id, transaction);
    if (season.status !== 'live') throw conflict('Улирал явагдаагүй байна.');
    const open = await Meeting.count({ where: { seasonId: id, status: ['scheduled', 'live'] }, transaction });
    if (open) throw conflict(`${open} уулзалт дуусаагүй байна. Эхлээд дуусгах эсвэл цуцална уу.`);
    await season.update({ status: 'finished', finishedAt: clock.now() }, { transaction });
    await audit(admin, 'finish', 'season', id, {}, transaction);
    return season;
  });
}

// Улирлыг бүх уулзалттай нь. Хамаарлын дарааллаар: DB өөрөө багтай уулзалтыг устгуулахгүй.
async function removeSeason(id, transaction) {
  const meetings = await Meeting.findAll({ where: { seasonId: id }, attributes: ['id'], transaction });
  await TeamBout.destroy({ where: { meetingId: meetings.map((m) => m.id) }, transaction });
  for (const Model of [Meeting, TeamMember, TeamEntry]) await Model.destroy({ where: { seasonId: id }, transaction });
  await Season.destroy({ where: { id }, transaction });
}

function deleteSeason(id, { admin, transaction: outer } = {}) {
  return tx(outer, async (transaction) => {
    const season = await lockSeason(id, transaction);
    if (season.status !== 'draft') throw conflict('Эхэлсэн улирлыг устгах боломжгүй.');
    if (await Meeting.count({ where: { seasonId: id }, transaction })) throw conflict('Уулзалт товлосон улирлыг устгах боломжгүй.');
    const photos = (await coachesOf({ '$entry.season_id$': id }, transaction)).map((c) => c.photo);
    await removeSeason(id, transaction);
    await audit(admin, 'delete', 'season', id, { name: season.name }, transaction);
    return photos;
  });
}
const coachesOf = (where, transaction) => TeamCoach.findAll({ where, include: ['entry'], transaction });

// ---- Баг ----
const teamSchema = {
  name: { label: 'Багийн нэр', required: true, max: 60 },
  shortName: { label: 'Богино нэр', max: 20 },
  letters: { label: '2 үсэг', required: true, max: 10 },
  color: { label: 'Өнгө', required: true, max: 10 },
  subtitle: { label: 'Тайлбар', max: 120 },
  about: { label: 'Багийн тухай', max: 1000 },
};
const companySchema = {
  name: { label: 'Компанийн нэр', required: true, max: 80 },
  since: { label: 'Үүсгэн байгуулагдсан он', type: 'int', nullable: true, min: 1800, max: 2100 },
};

function readTeam(body, options) {
  const data = validate(body, teamSchema, options);
  if (data.letters !== undefined) {
    data.letters = data.letters.toUpperCase();
    if (!/^\p{L}{2}$/u.test(data.letters)) throw bad('Товчлол яг 2 үсэг байна.');
  }
  if (data.color !== undefined) {
    data.color = data.color.toUpperCase();
    if (!/^#[0-9A-F]{6}$/.test(data.color)) throw bad('Өнгө #RRGGBB хэлбэртэй байна.');
  }
  if (body.companies !== undefined) {
    if (!Array.isArray(body.companies) || body.companies.length > 10) throw bad('Компанийн жагсаалт буруу байна (хамгийн ихдээ 10).');
    data.companies = body.companies.map((c) => ({ since: null, ...validate(c, companySchema) }));
  }
  return data;
}

async function assertName(name, transaction, exceptId = 0) {
  if (await Team.count({ where: { name, id: { [Op.ne]: exceptId } }, transaction })) throw conflict('Ийм нэртэй баг аль хэдийн байна.');
}

function assertDraft(season) {
  if (season.status !== 'draft') throw conflict('Улирал эхэлсэн тул баг нэмэх, хасах боломжгүй.');
}

// teamId өгвөл өмнө нь бүртгэсэн багийг, үгүй бол шинэ багийг улиралд оруулна
function addTeam(seasonId, body, { admin, transaction: outer } = {}) {
  const { teamId } = validate(body, { teamId: { label: 'Баг', type: 'int', min: 1 } });
  const data = teamId ? null : readTeam(body);
  return tx(outer, async (transaction) => {
    assertDraft(await lockSeason(seasonId, transaction));
    let team;
    if (teamId) {
      team = await Team.findByPk(teamId, { transaction });
      if (!team) throw notFound('Баг олдсонгүй.');
      if (await TeamEntry.count({ where: { seasonId, teamId }, transaction })) throw conflict('Энэ баг улиралд аль хэдийн орсон байна.');
    } else {
      await assertName(data.name, transaction);
      team = await Team.create(data, { transaction });
      await audit(admin, 'create', 'team', team.id, { name: team.name }, transaction);
    }
    const entry = await TeamEntry.create({ seasonId, teamId: team.id }, { transaction });
    await audit(admin, 'add_team', 'season', seasonId, { teamId: team.id }, transaction);
    return entry;
  });
}

function updateTeam(id, body, { admin, transaction: outer } = {}) {
  const data = readTeam(body, { partial: true });
  return tx(outer, async (transaction) => {
    const team = await Team.findByPk(id, { lock: transaction.LOCK.UPDATE, transaction });
    if (!team) throw notFound('Баг олдсонгүй.');
    if (data.name) await assertName(data.name, transaction, id);
    await team.update(data, { transaction });
    await audit(admin, 'update', 'team', id, { fields: Object.keys(data) }, transaction);
    return team;
  });
}

async function lockEntry(id, transaction) {
  const found = await TeamEntry.findByPk(id, { attributes: ['seasonId'], transaction });
  if (!found) throw notFound('Баг олдсонгүй.');
  const season = await lockSeason(found.seasonId, transaction);
  const entry = await TeamEntry.findByPk(id, { include: ['team'], transaction });
  if (!entry) throw notFound('Баг олдсонгүй.');
  if (season.status === 'finished') throw conflict('Дууссан улирлын багийг засах боломжгүй.');
  return { season, entry };
}

function removeTeam(entryId, { admin, transaction: outer } = {}) {
  return tx(outer, async (transaction) => {
    const { season, entry } = await lockEntry(entryId, transaction);
    assertDraft(season);
    if (await Meeting.count({ where: { [Op.or]: [{ homeId: entryId }, { awayId: entryId }] }, transaction })) {
      throw conflict('Энэ баг уулзалттай тул хасах боломжгүй.');
    }
    const photos = (await coachesOf({ teamEntryId: entryId }, transaction)).map((c) => c.photo);
    await entry.destroy({ transaction });
    await audit(admin, 'remove_team', 'season', season.id, { teamId: entry.teamId }, transaction);
    return photos;
  });
}

// ---- Бөхчүүд ----
// Бүтэн жагсаалтаар солино: дараалал, ахлагч хамт. seen: ажилтны харсан бөхчүүд, өөрчлөгдсөн бол 409.
function setMembers(entryId, { wrestlerIds, captainId = null, seen }, { admin, transaction: outer } = {}) {
  return tx(outer, async (transaction) => {
    const { season, entry } = await lockEntry(entryId, transaction);
    const before = await TeamMember.findAll({ where: { teamEntryId: entryId }, order: [['order', 'ASC']], transaction });
    const old = before.map((m) => m.wrestlerId);
    if (seen && (seen.length !== old.length || seen.some((id) => !old.includes(id)))) throw conflict('Багийн бүрэлдэхүүн өөрчлөгдсөн байна. Дахин ачаална уу.');
    if (new Set(wrestlerIds).size !== wrestlerIds.length) throw bad('Нэг бөх хоёр удаа орсон байна.');
    if (wrestlerIds.length > season.squadSize) throw conflict(`Багт хамгийн ихдээ ${season.squadSize} бөх байна.`);
    if (captainId !== null && !wrestlerIds.includes(captainId)) throw bad('Ахлагч багийн бөх байх ёстой.');
    if (season.status === 'live') {
      if (captainId === null) throw conflict('Багийн ахлагчийг сонгоно уу.');
      if (wrestlerIds.length < season.lineupSize) throw conflict(`Багт хамгийн багадаа ${season.lineupSize} бөх байна.`);
    }
    if (await Wrestler.count({ where: { id: wrestlerIds }, transaction }) !== wrestlerIds.length) throw notFound('Бөх олдсонгүй.');
    const taken = await TeamMember.findOne({
      where: { seasonId: season.id, wrestlerId: wrestlerIds, teamEntryId: { [Op.ne]: entryId } },
      include: ['wrestler', { association: 'entry', include: ['team'] }],
      transaction,
    });
    if (taken) throw conflict(`${taken.wrestler.name} энэ улиралд «${taken.entry.team.name}» багт байна.`);
    const gone = old.filter((id) => !wrestlerIds.includes(id));
    const booked = gone.length && await TeamBout.findOne({
      where: { status: { [Op.ne]: 'done' }, [Op.or]: [{ homeId: gone }, { awayId: gone }] },
      include: [{ association: 'meeting', where: { seasonId: season.id, status: ['scheduled', 'live'] } }],
      transaction,
    });
    if (booked) throw conflict('Хасах бөх товлосон эсвэл явагдаж буй уулзалтын бүрэлдэхүүнд байна. Эхлээд тэндээс солино уу.');
    await TeamMember.destroy({ where: { teamEntryId: entryId }, transaction });
    await TeamMember.bulkCreate(wrestlerIds.map((wrestlerId, order) => ({
      seasonId: season.id, teamEntryId: entryId, wrestlerId, order, captain: wrestlerId === captainId,
    })), { transaction });
    await audit(admin, 'members', 'team', entry.teamId, { seasonId: season.id, before: old, wrestlerIds, captainId }, transaction);
    return entry;
  });
}

// ---- Дасгалжуулагч ----
const coachSchema = {
  name: { label: 'Дасгалжуулагчийн нэр', required: true, max: 100 },
  title: { label: 'Цол', max: 100 },
  honored: { label: 'Гавьяат', type: 'bool' },
};
const MAX_COACHES = 2;

function addCoach(entryId, body, { admin, transaction: outer } = {}) {
  const data = validate(body, coachSchema);
  return tx(outer, async (transaction) => {
    const { entry } = await lockEntry(entryId, transaction);
    if (await TeamCoach.count({ where: { teamEntryId: entryId }, transaction }) >= MAX_COACHES) throw conflict(`Багт хамгийн ихдээ ${MAX_COACHES} дасгалжуулагч байна.`);
    const coach = await TeamCoach.create({ ...data, teamEntryId: entryId }, { transaction });
    await audit(admin, 'add_coach', 'team', entry.teamId, { coachId: coach.id }, transaction);
    return coach;
  });
}

// change(coach, transaction) → AuditLog-ийн үйлдлийн нэр
function editCoach(id, change, { admin, transaction: outer } = {}) {
  return tx(outer, async (transaction) => {
    const found = await TeamCoach.findByPk(id, { attributes: ['teamEntryId'], transaction });
    if (!found) throw notFound('Дасгалжуулагч олдсонгүй.');
    const { entry } = await lockEntry(found.teamEntryId, transaction);
    const coach = await TeamCoach.findByPk(id, { transaction });
    if (!coach) throw notFound('Дасгалжуулагч олдсонгүй.');
    const { photo } = coach;
    const action = await change(coach, transaction);
    await audit(admin, action, 'team', entry.teamId, { coachId: id }, transaction);
    return { entryId: entry.id, photo };
  });
}
const updateCoach = (id, body, options) => {
  const data = validate(body, coachSchema, { partial: true });
  return editCoach(id, async (c, transaction) => { await c.update(data, { transaction }); return 'update_coach'; }, options);
};
const setCoachPhoto = (id, photo, options) => editCoach(id, async (c, transaction) => { await c.update({ photo }, { transaction }); return 'update_coach'; }, options);
const removeCoach = (id, options) => editCoach(id, async (c, transaction) => { await c.destroy({ transaction }); return 'remove_coach'; }, options);

module.exports = {
  createSeason, updateSeason, startSeason, finishSeason, deleteSeason, removeSeason,
  addTeam, updateTeam, removeTeam, setMembers, addCoach, updateCoach, setCoachPhoto, removeCoach,
};
