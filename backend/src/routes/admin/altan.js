const router = require('express').Router();
const { AuditLog, Season, Team, TeamBout, TeamCoach } = require('../../models');
const audit = require('../../services/audit');
const altan = require('../../services/altan');
const teams = require('../../services/altanTeams');
const views = require('../../services/altanViews');
const { conflict } = require('../../services/errors');
const { removePublic, savePublic } = require('../../services/files');
const { validate, findOr404, parseId } = require('../../services/validate');
const { requireOwner } = require('../../middleware/auth');
const upload = require('../../middleware/upload');

const findSeason = (id) => findOr404(Season, id, {}, 'Улирал олдсонгүй.');
const by = (req) => ({ admin: req.admin });
const idOf = (req) => parseId(req.params.id);

// ---- Улирал: унших нь бүгдэд, өөрчлөх нь зөвхөн эзэмшигчид ----
router.get('/seasons', async (req, res) => res.json((await Season.findAll({ order: [['id', 'DESC']] })).map(views.seasonView)));
router.get('/seasons/:id', async (req, res) => res.json(await views.adminSeason(await findSeason(req.params.id))));
router.post('/seasons', requireOwner, async (req, res) => res.status(201).json(views.seasonView(await teams.createSeason(req.body, by(req)))));
router.put('/seasons/:id', requireOwner, async (req, res) => res.json(views.seasonView(await teams.updateSeason(idOf(req), req.body, by(req)))));
router.post('/seasons/:id/start', requireOwner, async (req, res) => res.json(views.seasonView(await teams.startSeason(idOf(req), by(req)))));
router.post('/seasons/:id/finish', requireOwner, async (req, res) => res.json(views.seasonView(await teams.finishSeason(idOf(req), by(req)))));
router.delete('/seasons/:id', requireOwner, async (req, res) => {
  await Promise.all((await teams.deleteSeason(idOf(req), by(req))).map(removePublic));
  res.json({ message: 'Улирал устлаа.' });
});

// ---- Баг ----
const entry = async (id) => {
  const [row] = await views.adminEntries({ id });
  return row;
};
router.get('/teams', async (req, res) => res.json((await Team.findAll({ order: [['name', 'ASC']] })).map(views.teamView)));
router.get('/seasons/:id/teams', async (req, res) => res.json(await views.adminEntries({ seasonId: (await findSeason(req.params.id)).id })));
router.post('/seasons/:id/teams', async (req, res) => res.status(201).json(await entry((await teams.addTeam(idOf(req), req.body, by(req))).id)));
router.put('/teams/:id', async (req, res) => res.json(views.teamView(await teams.updateTeam(idOf(req), req.body, by(req)))));
const setLogo = (save) => async (req, res) => {
  const team = await findOr404(Team, req.params.id, {}, 'Баг олдсонгүй.');
  const old = team.logo;
  await team.update({ logo: await save(req) });
  await audit(req.admin, 'update', 'team', team.id, { fields: ['logo'] });
  await removePublic(old);
  res.json(views.teamView(team));
};
router.post('/teams/:id/logo', upload, setLogo((req) => savePublic(req.file)));
router.delete('/teams/:id/logo', setLogo(() => null));

router.delete('/entries/:id', async (req, res) => {
  await Promise.all((await teams.removeTeam(idOf(req), by(req))).map(removePublic));
  res.json({ message: 'Багийг хаслаа.' });
});
router.put('/entries/:id/members', async (req, res) => {
  const ids = { type: 'ids', max: 40 };
  const empty = (key) => Array.isArray(req.body?.[key]) && !req.body[key].length;
  const read = (key, rule) => (empty(key) ? [] : validate(req.body, { [key]: rule })[key]);
  const wrestlerIds = read('wrestlerIds', { ...ids, label: 'Бөхчүүд', required: true });
  const seen = read('seen', { ...ids, label: 'Өмнөх бүрэлдэхүүн' });
  const { captainId } = validate(req.body, { captainId: { label: 'Ахлагч', type: 'int', nullable: true } });
  const row = await teams.setMembers(idOf(req), { wrestlerIds, seen, captainId }, by(req));
  res.json(await entry(row.id));
});
router.post('/entries/:id/coaches', async (req, res) => {
  const coach = await teams.addCoach(idOf(req), req.body, by(req));
  res.status(201).json({ ...await entry(coach.teamEntryId), coachId: coach.id });
});
router.put('/coaches/:id', async (req, res) => res.json(await entry((await teams.updateCoach(idOf(req), req.body, by(req))).entryId)));
router.post('/coaches/:id/photo', upload, async (req, res) => {
  const { id } = await findOr404(TeamCoach, req.params.id, {}, 'Дасгалжуулагч олдсонгүй.');
  const url = await savePublic(req.file);
  let done;
  try {
    done = await teams.setCoachPhoto(id, url, by(req));
  } catch (err) {
    await removePublic(url);
    throw err;
  }
  await removePublic(done.photo);
  res.json(await entry(done.entryId));
});
router.delete('/coaches/:id', async (req, res) => {
  const { entryId, photo } = await teams.removeCoach(idOf(req), by(req));
  await removePublic(photo);
  res.json(await entry(entryId));
});

// ---- Уулзалт ----
const meeting = async (req, res) => res.json(await views.adminMeeting(idOf(req)));
router.get('/seasons/:id/meetings', async (req, res) => res.json(await views.adminMeetings(await findSeason(req.params.id))));
router.post('/seasons/:id/meetings', async (req, res) => {
  const row = await altan.createMeeting(idOf(req), req.body, by(req));
  res.status(201).json(await views.adminMeeting(row.id));
});
router.get('/meetings/:id', meeting);
router.put('/meetings/:id', async (req, res) => {
  await altan.updateMeeting(idOf(req), req.body, by(req));
  await meeting(req, res);
});
for (const [path, action] of [['start', altan.startMeeting], ['finish', altan.finishMeeting], ['cancel', altan.cancelMeeting]]) {
  router.post(`/meetings/:id/${path}`, async (req, res) => {
    await action(idOf(req), by(req));
    await meeting(req, res);
  });
}
router.post('/meetings/:id/reopen', requireOwner, async (req, res) => {
  await altan.reopenMeeting(idOf(req), by(req));
  await meeting(req, res);
});
router.put('/meetings/:id/lineup', async (req, res) => {
  const ids = { type: 'ids', required: true, max: 15 };
  await altan.saveLineup(idOf(req), validate(req.body, { home: { ...ids, label: 'Эхний баг' }, away: { ...ids, label: 'Хоёр дахь баг' } }), by(req));
  await meeting(req, res);
});
router.post('/meetings/:id/substitute', async (req, res) => {
  const wrestler = { type: 'int', required: true };
  await altan.substitute(idOf(req), validate(req.body, {
    side: { label: 'Баг', enum: ['home', 'away'], required: true },
    outId: { ...wrestler, label: 'Гарах бөх' },
    inId: { ...wrestler, label: 'Орох бөх' },
    round: { ...wrestler, label: 'Даваа' },
  }), by(req));
  await meeting(req, res);
});
// Зөвхөн эцсийн оноо. seenNo заавал: ажилтны харсан resultNo (оноогүй байсан бол null)
router.post('/meetings/:id/score', async (req, res) => {
  const score = { type: 'int', required: true, min: 0 };
  const data = validate(req.body, {
    homeScore: { ...score, label: 'Эхний багийн оноо' }, awayScore: { ...score, label: 'Хоёр дахь багийн оноо' }, seenNo: { label: 'Өмнөх оноо', type: 'int', nullable: true },
  });
  if (data.seenNo === undefined) throw conflict('Дахин ачаална уу.');
  await altan.setScore(idOf(req), data, by(req));
  await meeting(req, res);
});

// ---- Барилдаан ----
// Илгээгдээгүй дүнг дахин илгээхийн өмнө энд шалгана: хэн, юу оруулсан, хос өөрчлөгдсөн эсэх
router.get('/bouts/:id', async (req, res) => {
  const b = await findOr404(TeamBout, req.params.id, { include: [...views.boutSides, 'meeting'] }, 'Барилдаан олдсонгүй.');
  const log = b.status === 'done' && await AuditLog.findOne({ where: { entity: 'team_bout', entityId: b.id, action: 'result' }, order: [['id', 'DESC']] });
  res.json({ bout: views.adminBout(b), meetingStatus: b.meeting.status, resultBy: log ? log.adminName : null });
});
const boutMeeting = async (res, bout) => res.json(await views.adminMeeting(bout.meetingId));
router.post('/bouts/:id/start', async (req, res) => boutMeeting(res, await altan.startBout(idOf(req), by(req))));
router.post('/bouts/:id/undo', async (req, res) => boutMeeting(res, await altan.undoBout(idOf(req), by(req))));
router.post('/bouts/:id/result', async (req, res) => {
  const { winnerId, ...seen } = validate(req.body, {
    winnerId: { label: 'Ялагч', type: 'int', required: true },
    homeId: { label: 'Эхний багийн бөх', type: 'int' },
    awayId: { label: 'Хоёр дахь багийн бөх', type: 'int' },
    undoNo: { label: 'Буцаалт', type: 'int' },
  });
  await boutMeeting(res, (await altan.setBoutResult(idOf(req), winnerId, { ...by(req), seen })).bout);
});

module.exports = router;
