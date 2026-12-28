const router = require('express').Router();
const { requireUser, requireWrestler } = require('../../middleware/auth');

router.use('/auth', require('./auth'));
router.use('/me', requireUser, require('./me'));
router.use('/bukh', requireUser, requireWrestler, require('./bukh'));
router.use(require('./public'));

module.exports = router;
