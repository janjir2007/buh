const crypto = require('crypto');
const { sequelize, SmsCode } = require('../models');
const { jwtSecret } = require('../config/env');
const { clock } = require('./dates');
const { bad } = require('./errors');

const TTL = 5 * 60 * 1000;
const MAX_ATTEMPTS = 5;

// 6-р алхамд жинхэнэ провайдер орно. Mock горимд код үргэлж 1234, юу ч илгээхгүй.
const mock = { newCode: () => '1234', send: async () => {} };
const provider = mock;

const hash = (phone, purpose, code) => crypto.createHmac('sha256', jwtSecret).update(`${phone}|${purpose}|${code}`).digest('hex');

async function sendCode(phone, purpose) {
  const code = provider.newCode();
  await SmsCode.upsert({
    phone, purpose, codeHash: hash(phone, purpose, code), attempts: 0, expiresAt: new Date(clock.now().getTime() + TTL),
  }, { conflictFields: ['phone', 'purpose'] });
  await provider.send(phone, `Монгол бөх: таны код ${code}`);
}

// Код зөв бол нэг удаа хэрэглэж, fn-ийг мөн transaction дотор ажиллуулна.
// Буруу оролдлогын тоо rollback болохгүйн тулд алдааг transaction-ий гадна шиднэ.
async function useCode(phone, purpose, code, fn) {
  const result = await sequelize.transaction(async (transaction) => {
    const row = await SmsCode.findOne({ where: { phone, purpose }, lock: transaction.LOCK.UPDATE, transaction });
    if (!row || row.expiresAt <= clock.now() || row.attempts >= MAX_ATTEMPTS) return { failed: true };
    if (row.codeHash !== hash(phone, purpose, code)) {
      await row.increment('attempts', { transaction });
      return { failed: true };
    }
    await row.destroy({ transaction });
    return { value: await fn(transaction) };
  });
  if (result.failed) throw bad('Код буруу эсвэл хугацаа нь дууссан байна.');
  return result.value;
}

module.exports = { sendCode, useCode };
