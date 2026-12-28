const { sequelize, SocialAccount, User } = require('../models');
const { ApiError } = require('./errors');

// 6-р алхамд Google, Facebook-ийн token-ийг энд жинхэнээсээ шалгана.
// Mock: "mock:<id>:<нэр>"
function verify(provider, token) {
  const match = /^mock:([\w-]{1,64}):(.{1,100})$/u.exec(token);
  if (!match || !match[2].trim()) throw new ApiError(401, 'Нэвтрэлтийг баталгаажуулж чадсангүй.');
  return { providerId: match[1], name: match[2].trim() };
}

async function socialLogin(provider, token) {
  const { providerId, name } = verify(provider, token);
  const find = () => SocialAccount.findOne({ where: { provider, providerId }, include: ['user'] });
  const found = await find();
  if (found) return found.user;
  try {
    return await sequelize.transaction(async (transaction) => {
      const user = await User.create({ name }, { transaction });
      await SocialAccount.create({ provider, providerId, userId: user.id }, { transaction });
      return user;
    });
  } catch (err) {
    // Хоёр хүсэлт зэрэг ирвэл нөгөөх нь үүсгэсэн
    if (err.name === 'SequelizeUniqueConstraintError') return (await find()).user;
    throw err;
  }
}

module.exports = { socialLogin };
