const router = require('express').Router();
const {
  sequelize, Follow, Notification, NotificationSetting, ProfileChange, RoleRequest, SmsCode, User, Wrestler,
} = require('../../models');
const { TITLE_LEVELS } = require('../../config/constants');
const { signToken, checkPassword } = require('../../services/auth');
const { clock } = require('../../services/dates');
const { bad } = require('../../services/errors');
const { removePrivate, withPrivate } = require('../../services/files');
const { submitRole } = require('../../services/requests');
const { validate, passwordRule, paginate, findOr404, parseId } = require('../../services/validate');
const { remindersOf, setReminder } = require('../../services/tournaments');
const { card } = require('../../services/views');
const { standings, winsToday } = require('../../services/wrestlers');
const limits = require('../../middleware/limits');
const upload = require('../../middleware/upload');

const requestView = (r) => r && {
  id: r.id, name: r.name, aimag: r.aimag, titleLevel: r.titleLevel, status: r.status, reason: r.reason, createdAt: r.createdAt,
};
const latestRole = (userId) => RoleRequest.findOne({ where: { userId }, order: [['id', 'DESC']] });

async function meView(user) {
  const [wrestler, role, following] = await Promise.all([
    Wrestler.findOne({ where: { userId: user.id }, include: ['title'] }),
    latestRole(user.id),
    Follow.count({ where: { userId: user.id } }),
  ]);
  return {
    id: user.id, name: user.name, phone: user.phone, hasPassword: Boolean(user.passwordHash), following, wrestler: card(wrestler), roleRequest: requestView(role),
  };
}

router.get('/', async (req, res) => res.json(await meView(req.user)));

router.put('/', async (req, res) => {
  await req.user.update(validate(req.body, { name: { label: 'Нэр', required: true, max: 100 } }));
  res.json(await meView(req.user));
});

async function confirmPassword(user, password) {
  if (!await checkPassword(user, password)) throw bad('Одоогийн нууц үг буруу байна.');
}
const currentRule = { label: 'Одоогийн нууц үг', raw: true, required: true };

router.post('/password', limits.password(), async (req, res) => {
  const data = validate(req.body, { current: currentRule, password: passwordRule });
  await confirmPassword(req.user, data.current);
  await req.user.setPassword(data.password);
  await req.user.save();
  // Бусад төхөөрөмж гарна, энэ төхөөрөмж шинэ token-той үлдэнэ
  res.json({ token: signToken(req.user, 'user') });
});

// Акаунт устгах. Бөхийн нийтийн мэдээлэл холбооны бүртгэл тул үлдэнэ, зөвхөн холбоос нь тасарна.
router.delete('/', limits.password(), async (req, res) => {
  const { user } = req;
  if (user.passwordHash) await confirmPassword(user, validate(req.body ?? {}, { password: currentRule }).password);
  const photos = await sequelize.transaction(async (transaction) => {
    const roles = await RoleRequest.findAll({ where: { userId: user.id }, transaction });
    const wrestler = await Wrestler.findOne({ where: { userId: user.id }, transaction });
    // Утасны дугаар үлдэх хоёр газар
    if (wrestler) await ProfileChange.destroy({ where: { wrestlerId: wrestler.id, field: 'phone' }, transaction });
    if (user.phone) await SmsCode.destroy({ where: { phone: user.phone }, transaction });
    await User.destroy({ where: { id: user.id }, transaction });
    return roles.map((r) => r.photo);
  });
  await Promise.all(photos.map(removePrivate));
  res.json({ message: 'Таны бүртгэл устлаа.' });
});

router.get('/follows', async (req, res) => {
  const rows = await Follow.findAll({
    where: { userId: req.user.id }, include: [{ association: 'wrestler', include: ['title'] }], order: [['id', 'ASC']],
  });
  const ids = rows.map((r) => r.wrestlerId);
  const [now, wins] = await Promise.all([standings(ids), winsToday(ids)]);
  res.json(rows.map((r) => ({ ...card(r.wrestler), now: now.get(r.wrestlerId) ?? null, wins: wins.get(r.wrestlerId) })));
});

router.put('/follows/:wrestlerId', async (req, res) => {
  const w = await findOr404(Wrestler, req.params.wrestlerId, {}, 'Бөх олдсонгүй.');
  await Follow.bulkCreate([{ userId: req.user.id, wrestlerId: w.id }], { ignoreDuplicates: true });
  res.json({ following: true });
});

router.delete('/follows/:wrestlerId', async (req, res) => {
  await Follow.destroy({ where: { userId: req.user.id, wrestlerId: parseId(req.params.wrestlerId) } });
  res.json({ following: false });
});

router.get('/reminders', async (req, res) => res.json(await remindersOf(req.user.id)));
router.put('/reminders/:tournamentId', async (req, res) => res.json(await setReminder(req.user.id, parseId(req.params.tournamentId), true)));
router.delete('/reminders/:tournamentId', async (req, res) => res.json(await setReminder(req.user.id, parseId(req.params.tournamentId), false)));

const settingsView = ({ followedMatch, followedResult, newTournament }) => ({ followedMatch, followedResult, newTournament });
async function settingsOf(userId) {
  await NotificationSetting.bulkCreate([{ userId }], { ignoreDuplicates: true });
  return NotificationSetting.findOne({ where: { userId } });
}

router.get('/notification-settings', async (req, res) => res.json(settingsView(await settingsOf(req.user.id))));
router.put('/notification-settings', async (req, res) => {
  const data = validate(req.body, {
    followedMatch: { label: 'Миний бөх барилдах үед', type: 'bool' },
    followedResult: { label: 'Миний бөхийн дүн гарахад', type: 'bool' },
    newTournament: { label: 'Шинэ тэмцээн зарлахад', type: 'bool' },
  }, { partial: true });
  res.json(settingsView(await (await settingsOf(req.user.id)).update(data)));
});

router.get('/notifications', async (req, res) => {
  const page = await paginate(Notification, req, { where: { userId: req.user.id }, order: [['id', 'DESC']] }, (rows) => rows.map(
    ({ id, type, title, body, data, readAt, createdAt }) => ({ id, type, title, body, data, readAt, createdAt }),
  ));
  res.json({ ...page, unread: await Notification.count({ where: { userId: req.user.id, readAt: null } }) });
});
router.post('/notifications/read', async (req, res) => {
  await Notification.update({ readAt: clock.now() }, { where: { userId: req.user.id, readAt: null } });
  res.json({ unread: 0 });
});

// "Би бөх" хүсэлт: multipart, image = бөхийн үнэмлэх
router.get('/role-request', async (req, res) => res.json(requestView(await latestRole(req.user.id))));
router.post('/role-request', upload, async (req, res) => {
  const data = validate(req.body, {
    name: { label: 'Овог, нэр', required: true, max: 100 },
    aimag: { label: 'Аймаг', required: true, max: 100 },
    titleLevel: { label: 'Одоогийн цол', enum: TITLE_LEVELS, nullable: true },
  });
  const request = await submitRole(req.user.id, data, (create) => withPrivate(req.file, create));
  res.status(201).json(requestView(request));
});

module.exports = router;
module.exports.meView = meView;
