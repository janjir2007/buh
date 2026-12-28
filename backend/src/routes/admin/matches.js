const router = require('express').Router();
const { AuditLog, Match } = require('../../models');
const bracket = require('../../services/bracket');
const { sides } = require('../../services/tournaments');
const { tournamentView } = require('../../services/views');
const { validate, findOr404, parseId } = require('../../services/validate');
const { adminMatch } = require('./views');

const view = async (id) => adminMatch(await Match.findByPk(id, { include: sides }));

// Илгээгдээгүй дүнг дахин илгээхийн өмнө энд шалгана: хэн, юу оруулсан, хос өөрчлөгдсөн эсэх
router.get('/:id', async (req, res) => {
  const m = await findOr404(Match, req.params.id, { include: [...sides, 'tournament'] }, 'Барилдаан олдсонгүй.');
  const log = m.status === 'done' && await AuditLog.findOne({ where: { entity: 'match', entityId: m.id, action: 'result' }, order: [['id', 'DESC']] });
  res.json({ match: adminMatch(m), tournament: tournamentView(m.tournament), resultBy: log ? log.adminName : null });
});

router.post('/:id/start', async (req, res) => {
  const m = await bracket.startMatch(parseId(req.params.id), { admin: req.admin });
  res.json({ match: await view(m.id) });
});
router.post('/:id/result', async (req, res) => {
  const { winnerId, ...seen } = validate(req.body, {
    winnerId: { label: 'Ялагч', type: 'int', required: true },
    redId: { label: 'Улаан', type: 'int' },
    blueId: { label: 'Хөх', type: 'int' },
    undoNo: { label: 'Буцаалт', type: 'int' },
  });
  const { match, ...rest } = await bracket.setResult(parseId(req.params.id), winnerId, { admin: req.admin, seen });
  res.json({ match: await view(match.id), ...rest });
});
router.post('/:id/undo', async (req, res) => {
  const m = await bracket.undoResult(parseId(req.params.id), { admin: req.admin });
  res.json({ match: await view(m.id) });
});

module.exports = router;
