const { sequelize, Title } = require('./models');
const { titles } = require('./data/seedData');

// Нэг зүйлд зэрэг хоёр хүлээгдэж буй хүсэлт байхгүй
const PENDING_UNIQUE = {
  role_requests: ['user_id'],
  title_requests: ['wrestler_id', 'title_id'],
  profile_changes: ['wrestler_id', 'field'],
};

const CHECKS = {
  matches_winner_ck: ['matches', 'winner_id IS NULL OR winner_id = red_id OR (blue_id IS NOT NULL AND winner_id = blue_id)'],
  matches_done_ck: ['matches', "(status = 'done') = (winner_id IS NOT NULL)"],
  matches_bye_ck: ['matches', 'bye = (blue_id IS NULL)'],
  matches_pair_ck: ['matches', 'blue_id IS NULL OR red_id <> blue_id'],
  season_records_ck: ['season_records', 'wins >= 0 AND losses >= 0'],
};

// Хүснэгтийн бүтцийг шинэчилнэ. Өгөгдөл устгахгүй. force зөвхөн тестэд (бүх хүснэгтийг дахин үүсгэнэ).
async function migrate({ force = false } = {}) {
  await sequelize.sync(force ? { force: true } : { alter: true });
  // Нэг бөх нэг тэмцээнд нэг л идэвхтэй бүртгэлтэй (татгалзсан, хассан бол дахин орж болно).
  // Нөхцөл нь өөрчлөгдсөн байж болох тул дахин үүсгэнэ.
  await sequelize.query('DROP INDEX IF EXISTS entries_active_uq');
  await sequelize.query(`CREATE UNIQUE INDEX entries_active_uq
    ON entries (tournament_id, wrestler_id) WHERE status IN ('pending', 'approved')`);
  for (const [table, columns] of Object.entries(PENDING_UNIQUE)) {
    await sequelize.query(`CREATE UNIQUE INDEX IF NOT EXISTS ${table}_pending_uq
      ON ${table} (${columns.join(', ')}) WHERE status = 'pending'`);
  }
  // confirmed_round багана нэмэгдэхээс өмнөх тэмцээн: барилдаан нь эхэлсэн даваа батлагдсанд тооцогдоно
  await sequelize.query(`UPDATE tournaments t SET confirmed_round = t.current_round - CASE WHEN EXISTS (
      SELECT 1 FROM matches m WHERE m.tournament_id = t.id AND m.round = t.current_round AND NOT m.bye AND m.status <> 'pending'
    ) THEN 0 ELSE 1 END WHERE t.confirmed_round = 0 AND t.current_round > 0`);
  // Цолны жагсаалтад дутуу байсан Улсын аварга. Хоосон санд seed нэмнэ.
  const lion = await Title.findOne({ where: { name: 'Улсын арслан' } });
  if (lion) {
    const { name, ...rest } = titles.find((t) => t.name === 'Улсын аварга');
    await Title.findOrCreate({ where: { name }, defaults: { ...rest, order: lion.order + 10 } });
  }
  for (const [name, [table, rule]] of Object.entries(CHECKS)) {
    await sequelize.query(`ALTER TABLE ${table} DROP CONSTRAINT IF EXISTS ${name}`);
    await sequelize.query(`ALTER TABLE ${table} ADD CONSTRAINT ${name} CHECK (${rule})`);
  }
}

module.exports = migrate;

if (require.main === module) {
  migrate()
    .then(() => console.log(`Хүснэгтийн бүтэц шинэчлэгдлээ: ${sequelize.config.database}`))
    .catch((err) => {
      console.error('Migrate алдаа:', err);
      process.exitCode = 1;
    })
    .finally(() => sequelize.close());
}
