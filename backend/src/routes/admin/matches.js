const router = require('express').Router();
const { Match } = require('../../models');
const bracket = require('../../services/bracket');
const { sides } = require('../../services/tournaments');
const { validate, parseId } = require('../../services/validate');
const { adminMatch } = require('./views');

const view = async (id) => adminMatch(await Match.findByPk(id, { include: sides }));

router.post('/:id/start', async (req, res) => {
  const m = await bracket.startMatch(parseId(req.params.id), { admin: req.admin });
  res.json({ match: await view(m.id) });
});
router.post('/:id/result', async (req, res) => {
  const { winnerId } = validate(req.body, { winnerId: { label: 'Ялагч', type: 'int', required: true } });
  const { match, ...rest } = await bracket.setResult(parseId(req.params.id), winnerId, { admin: req.admin });
  res.json({ match: await view(match.id), ...rest });
});
router.post('/:id/undo', async (req, res) => {
  const m = await bracket.undoResult(parseId(req.params.id), { admin: req.admin });
  res.json({ match: await view(m.id) });
});

module.exports = router;
