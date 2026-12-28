const router = require('express').Router();
const { PointRule } = require('../../models');
const audit = require('../../services/audit');
const { bad } = require('../../services/errors');
const { totals } = require('../../services/points');
const { validate, findOr404 } = require('../../services/validate');
const { requireOwner } = require('../../middleware/auth');

const schema = {
  name: { label: 'Нэр', required: true },
  participationBonus: { label: 'Оролцооны нэмэгдэл', type: 'int', required: true, min: 0, max: 100000 },
  firstPaidRound: { label: 'Оноо өгч эхлэх даваа', type: 'int', required: true, min: 1, max: 10 },
  byeCounts: { label: 'Чөлөөтэй давсныг тооцох', type: 'bool' },
};

// { "1": 50, ... }: даваа 1-10, оноо 0-ээс дээш бүхэл тоо
function table(body, required) {
  const t = body?.pointsByRoundsWon;
  if (t === undefined && !required) return {};
  const ok = t && typeof t === 'object' && !Array.isArray(t) && Object.keys(t).length
    && Object.entries(t).every(([r, p]) => /^([1-9]|10)$/.test(r) && Number.isInteger(p) && p >= 0 && p <= 100000);
  if (!ok) throw bad('Даваа тус бүрийн оноо буруу байна.');
  return { pointsByRoundsWon: t };
}
const view = (r) => ({ ...r.toJSON(), totalByRoundsWon: totals(r) });

// Тэмцээн үүсгэхэд ажилтан сонгодог тул уншихыг бүгдэд
router.get('/', async (req, res) => res.json((await PointRule.findAll({ order: [['id', 'ASC']] })).map(view)));

// Өөрчлөлт зөвхөн дараа дуусах тэмцээнд нөлөөлнө: бичигдсэн PointEntry хэвээр
router.post('/', requireOwner, async (req, res) => {
  const rule = await PointRule.create({ ...validate(req.body, schema), ...table(req.body, true) });
  await audit(req.admin, 'create', 'point_rule', rule.id, { name: rule.name });
  res.status(201).json(view(rule));
});
router.put('/:id', requireOwner, async (req, res) => {
  const rule = await findOr404(PointRule, req.params.id);
  await rule.update({ ...validate(req.body, schema, { partial: true }), ...table(req.body, false) });
  await audit(req.admin, 'update', 'point_rule', rule.id, { name: rule.name });
  res.json(view(rule));
});

module.exports = router;
