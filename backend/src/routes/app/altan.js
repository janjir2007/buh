const router = require('express').Router();
const { publicHome, publicMeeting, publicTeam } = require('../../services/altanViews');
const { parseId } = require('../../services/validate');

// Алтан цом. Нэвтрэлтгүй. Улирал байхгүй бол алдаа биш, season: null.
router.get('/', async (req, res) => res.json(await publicHome()));
router.get('/teams/:id', async (req, res) => res.json(await publicTeam(parseId(req.params.id))));
router.get('/meetings/:id', async (req, res) => res.json(await publicMeeting(parseId(req.params.id))));

module.exports = router;
