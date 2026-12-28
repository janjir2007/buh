const router = require('express').Router();
const { AuditLog } = require('../../models');
const { paginate, queryId, queryText } = require('../../services/validate');

router.get('/', async (req, res) => {
  const where = { entity: queryText(req, 'entity'), entityId: queryId(req, 'entityId'), action: queryText(req, 'action') };
  for (const k of Object.keys(where)) if (where[k] === undefined) delete where[k];
  res.json(await paginate(AuditLog, req, { where, order: [['id', 'DESC']] }));
});

module.exports = router;
