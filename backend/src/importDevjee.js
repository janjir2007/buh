// Дэвжээ.мн-ийн нийтийн өгөгдлийг buh санд оруулна. Нэвтрэлт шаардах API-д хүрэхгүй.
require('./config/env');
const {
  sequelize, Title, Wrestler, WrestlerTitle, Tournament, Match, Entry, PointRule, PointEntry, Season,
} = require('./models');

const HOME = 'https://tournaments.devjee.workers.dev/home';
const LIVE = (id) => `https://tournament-state.devjee.workers.dev/live/${id}/state`;
const WRESTLER = (id) => `https://wrestlers.devjee.workers.dev/${encodeURIComponent(id)}`;
const WIN_STATS = 'https://api.devjee.mn/win-stats';
const TOP = 'https://api.devjee.mn/top-wrestlers';
const PHOTO = (path) => `https://firebasestorage.googleapis.com/v0/b/bukh-dd4e0.appspot.com/o/${encodeURIComponent(path)}?alt=media`;

const AIMAG = {
  1: 'Архангай', 2: 'Баян-Өлгий', 3: 'Баянхонгор', 4: 'Булган', 5: 'Говь-Алтай', 6: 'Говьсүмбэр',
  7: 'Дархан-Уул', 8: 'Дорноговь', 9: 'Дорнод', 10: 'Дундговь', 11: 'Завхан', 12: 'Орхон',
  13: 'Өвөрхангай', 14: 'Өмнөговь', 15: 'Сүхбаатар', 16: 'Сэлэнгэ', 17: 'Төв', 18: 'Увс',
  19: 'Улаанбаатар', 20: 'Ховд', 21: 'Хөвсгөл', 22: 'Хэнтий', 23: 'Бусад',
};

// Дэвжээний цолын дугаар → buh Title. Цэрэг, аймаг ижил түвшин.
const TITLES = [
  [2, 'sum', 'Сумын начин'], [3, 'sum', 'Сумын харцага'], [4, 'sum', 'Сумын заан'],
  [5, 'aimag', 'Цэргийн начин'], [6, 'aimag', 'Цэргийн харцага'], [7, 'aimag', 'Цэргийн заан'], [8, 'aimag', 'Цэргийн арслан'],
  [9, 'aimag', 'Аймгийн начин'], [10, 'aimag', 'Аймгийн харцага'], [11, 'aimag', 'Аймгийн заан'], [12, 'aimag', 'Аймгийн арслан'],
  [13, 'uls', 'Улсын начин'], [14, 'uls', 'Улсын харцага'], [15, 'uls', 'Улсын заан'], [16, 'uls', 'Улсын гарьд'],
  [17, 'uls', 'Улсын арслан'], [18, 'uls', 'Улсын аварга'], [19, 'uls', 'Далай аварга'], [20, 'uls', 'Даян аварга'], [21, 'uls', 'Дархан аварга'],
];

const clip = (value, max = 250) => String(value ?? '').trim().slice(0, max);
const intOrNull = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
};

async function getJson(url) {
  const res = await fetch(url, { headers: { Accept: 'application/json', 'User-Agent': 'buh-import' } });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

// Дэвжээ.мн нийтийн /state хариуны sig-ийг сайттай ижил тайлна. Үүнгүйгээр зарим давааны ялагч эсрэгээр орно.
const SIG_KEY = 8;
const SIG_MIX = [1540483477, 739982445];
function sigByte(words) {
  return words.reduce((sum, word, i) => {
    words[i] = word + 1831565813 | 0;
    let mixed = Math.imul(words[i] ^ words[i] >>> 15, 1 | words[i]);
    mixed = mixed + Math.imul(mixed ^ mixed >>> 7, 61 | mixed) ^ mixed;
    return sum ^ (mixed ^ mixed >>> 14) >>> 0 & 255;
  }, 0);
}
function decodeSig(sig) {
  if (!sig) return [];
  const bytes = Array.from(atob(sig), (ch) => ch.charCodeAt(0));
  const key = SIG_MIX.map((mix, i) => bytes.slice(4 * i, 4 * i + 4).reduce((n, b) => n << 8 | b, 0) ^ mix);
  const text = String.fromCharCode(...bytes.slice(SIG_KEY).map((b) => b ^ sigByte(key))).trimEnd();
  if (!text) return [];
  const parts = text.split(',');
  return Array.from({ length: parts.length / 4 }, (_, i) => {
    const [mid, round, a, b] = parts.slice(4 * i, 4 * i + 4);
    return { mid, round: Number(round), wids: [a, b] };
  });
}
function remapTable(entries) {
  const cache = new Map();
  const mids = new Set(entries.map(({ mid }) => mid));
  const widIn = (round, id) => {
    let map = cache.get(round);
    if (!map) {
      const swapped = new Map();
      for (const { wids } of entries.filter((e) => e.round < round).sort((a, b) => a.round - b.round)) {
        const [left, right] = wids.map((wid) => swapped.get(wid) ?? wid);
        swapped.set(wids[0], right);
        swapped.set(wids[1], left);
      }
      map = new Map([...swapped].map(([from, to]) => [to, from]));
      cache.set(round, map);
    }
    return map.get(id) ?? id;
  };
  return { mids, widIn };
}
function decodeNode(path, value, table) {
  if (Array.isArray(value)) return value.map((item, i) => decodeNode([...path, String(i)], item, table));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => {
      const next = [...path, key];
      const mapped = next.length === 3 && next[1] === 'd' ? table.widIn(Number(next[0]), key) : key;
      return [mapped, decodeNode(next, item, table)];
    }));
  }
  const [round, kind, mid, field] = path;
  if (kind === 'm' && path.length === 4) {
    if (field === 'w' && table.mids.has(mid)) return value === 1 ? 2 : value === 2 ? 1 : value;
    if ((field === 'w1' || field === 'w2') && typeof value === 'string') return table.widIn(Number(round), value);
  }
  return kind === 'g' && path.length === 5 && field === 'w' && typeof value === 'string' ? table.widIn(Number(round), value) : value;
}
function decodeLive(payload) {
  const entries = decodeSig(payload.sig);
  if (!entries.length) return payload.snapshot;
  return { ...payload.snapshot, r: decodeNode([], payload.snapshot.r, remapTable(entries)) };
}

async function mapPool(items, limit, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const at = i++;
      out[at] = await fn(items[at], at);
    }
  }));
  return out;
}

function shortName(row) {
  const first = clip(row.firstName, 80);
  const last = clip(row.lastName, 80);
  if (last && first) return `${[...last][0]}.${first}`;
  return first || last || 'Нэргүй';
}

function photoOf(row) {
  return row?.imagePath ? PHOTO(row.imagePath) : null;
}

async function ensureTitles() {
  const byDevjee = new Map();
  for (const [id, level, name] of TITLES) {
    const [row] = await Title.findOrCreate({
      where: { name },
      defaults: { level, order: id * 10, requirement: '' },
    });
    if (row.level !== level || row.order !== id * 10) await row.update({ level, order: id * 10 });
    byDevjee.set(id, row);
  }
  return byDevjee;
}

// Доорх TRUNCATE … CASCADE нь wrestlers-ээр дамжиж Алтан цомын бүрэлдэхүүн, барилдааныг ч устгана.
// Тэдгээр нь бүгд улиралд харьяалагддаг: нэг ч улирал байвал импорт юунд ч хүрэхгүй.
async function assertNoAltan(transaction) {
  const seasons = await Season.count({ transaction });
  if (!seasons) return;
  throw new Error(`Алтан цомын ${seasons} улирал байна. Импорт бүх бөхийг устгаж дахин үүсгэдэг тул Алтан цомын бүрэлдэхүүн, барилдаан хамт устах байсан. `
    + 'Юу ч өөрчлөөгүй, зогслоо. Демо улирал бол эхлээд: npm run altan-demo -- --remove. Жинхэнэ улиралтай санд импорт хийж болохгүй.');
}

async function clearPublic() {
  await sequelize.transaction(async (transaction) => {
    // Татаж байх хооронд улирал үүссэн байж болно: шалгалт, устгал хоёрын завсарт шинэ улирал орохгүй
    await sequelize.query('LOCK TABLE seasons IN SHARE MODE', { transaction });
    await assertNoAltan(transaction);
    await sequelize.query(`
      TRUNCATE matches, point_entries, entries, wrestler_titles, naadam_results, season_records, tournaments, wrestlers
      RESTART IDENTITY CASCADE
    `, { transaction });
  });
}

async function loadWrestler(id) {
  try {
    return await getJson(WRESTLER(id));
  } catch {
    return null;
  }
}

function wrestlerFields(row, titles, aimagHint) {
  const titleId = titles.get(Number(row.title))?.id ?? null;
  let club = '';
  try {
    const aff = typeof row.affiliations === 'string' ? JSON.parse(row.affiliations) : row.affiliations;
    if (Array.isArray(aff) && aff[0]) club = clip(aff[0], 120);
  } catch { /* хоосон */ }
  return {
    name: shortName(row),
    aimag: AIMAG[Number(row.aimag)] || clip(aimagHint, 80) || '',
    sum: '',
    club,
    birthDate: /^\d{4}-\d{2}-\d{2}$/.test(row.dateOfBirth || '') ? row.dateOfBirth : null,
    height: intOrNull(row.height),
    weight: intOrNull(row.weight),
    photo: photoOf(row),
    titleId,
  };
}

async function importTitles(wrestlerId, row, titles) {
  let docs = [];
  try {
    docs = typeof row.titleDocs === 'string' ? JSON.parse(row.titleDocs) : row.titleDocs || [];
  } catch { docs = []; }
  const seen = new Set();
  for (const doc of docs) {
    const title = titles.get(Number(doc.title));
    const year = Number(String(doc.date || doc.fulfilledOn || '').slice(0, 4));
    if (!title || !year || seen.has(title.id)) continue;
    seen.add(title.id);
    await WrestlerTitle.create({ wrestlerId, titleId: title.id, year, naadam: clip(doc.date || '', 200) });
  }
}

async function main() {
  await sequelize.authenticate();
  await assertNoAltan();
  const titles = await ensureTitles();
  const [rule] = await PointRule.findOrCreate({
    where: { name: 'Дэвжээ.мн' },
    defaults: { participationBonus: 0, firstPaidRound: 1, pointsByRoundsWon: { 1: 1 }, byeCounts: true },
  });

  const [home, stats, top] = await Promise.all([getJson(HOME), getJson(WIN_STATS), getJson(TOP)]);
  const scheduled = home.scheduled?.[0] || home.home?.find((t) => (t.tags || []).includes('live'));
  if (!scheduled?.id) throw new Error('Өнөөдрийн тэмцээн олдсонгүй.');
  const live = await getJson(LIVE(scheduled.id));
  const snapshot = decodeLive(live);
  const rounds = snapshot?.r || [];
  const matchIds = new Set();
  for (const round of rounds) {
    for (const m of Object.values(round.m || {})) {
      if (m.w1) matchIds.add(m.w1);
      if (m.w2) matchIds.add(m.w2);
    }
  }

  const aimagHint = new Map();
  for (const group of [...(top.byAimag || []), ...(top.byTitle || [])]) {
    for (const w of group.wrestlers || []) {
      if (w.aimagSum) aimagHint.set(w.id, w.aimagSum.split(',')[0]);
    }
  }

  const detailIds = [...new Set([...matchIds, ...(stats.entries || []).map((e) => e.wrestler.id)])];
  console.log(`Тэмцээн: ${scheduled.name}`);
  console.log(`Бөх татаж байна: ${detailIds.length}`);
  const details = await mapPool(detailIds, 12, loadWrestler);
  const byExternal = new Map();
  for (const row of details) if (row?.id) byExternal.set(row.id, row);

  await clearPublic();

  const localId = new Map();
  const upsert = async (externalId, fallback) => {
    if (localId.has(externalId)) return localId.get(externalId);
    const row = byExternal.get(externalId);
    const fields = row
      ? wrestlerFields(row, titles, aimagHint.get(externalId))
      : {
          name: clip(fallback?.name || externalId, 100),
          aimag: clip(aimagHint.get(externalId) || fallback?.aimag || '', 80),
          titleId: titles.get(Number(fallback?.title?.id))?.id ?? null,
          photo: null,
        };
    const created = await Wrestler.create(fields);
    localId.set(externalId, created.id);
    if (row) await importTitles(created.id, row, titles);
    return created.id;
  };

  for (const id of matchIds) await upsert(id);
  for (const entry of stats.entries || []) {
    await upsert(entry.wrestler.id, entry.wrestler);
  }

  const today = snapshot.date || scheduled.date;
  const lastRound = rounds.reduce((n, round, i) => (Object.keys(round.m || {}).length ? i + 1 : n), 0) || 1;
  const lastMatches = Object.values(rounds[lastRound - 1]?.m || {});
  const finalMatch = lastMatches.length === 1 ? lastMatches[0] : null;
  const championExternal = finalMatch && (finalMatch.w === 1 ? finalMatch.w1 : finalMatch.w === 2 ? finalMatch.w2 : null);
  const finished = Boolean(championExternal);
  const tournament = await Tournament.create({
    name: clip(snapshot.name || scheduled.name),
    date: today,
    location: clip(scheduled.arena || ''),
    size: Math.max(matchIds.size, 2),
    pointRuleId: rule.id,
    status: finished ? 'finished' : 'live',
    currentRound: lastRound,
    confirmedRound: lastRound,
    startedAt: new Date(),
    finishedAt: finished ? new Date() : null,
  });

  let resultNo = 1;
  let positionBase = 0;
  const now = Date.now();
  for (let r = 0; r < rounds.length; r++) {
    const matches = Object.values(rounds[r].m || {});
    let position = 1;
    for (const m of matches) {
      const redId = localId.get(m.w1);
      const blueId = m.w2 ? localId.get(m.w2) : null;
      if (!redId) continue;
      const winnerSide = m.w;
      const winnerId = winnerSide === 1 ? redId : winnerSide === 2 ? blueId : null;
      const pending = !winnerId;
      await Match.create({
        tournamentId: tournament.id,
        round: r + 1,
        position: position++,
        redId,
        blueId,
        bye: !blueId,
        winnerId: blueId ? winnerId : redId,
        status: pending && blueId ? (r + 1 === lastRound && !finished ? 'live' : 'pending') : 'done',
        startedAt: pending ? new Date(now - 8 * 60 * 1000) : new Date(now - (rounds.length - r) * 20 * 60 * 1000),
        finishedAt: pending ? null : new Date(now - (rounds.length - r) * 15 * 60 * 1000),
        resultNo: pending ? null : resultNo++,
      });
    }
    positionBase += matches.length;
  }
  void positionBase;

  await Entry.bulkCreate([...matchIds].map((id) => ({
    tournamentId: tournament.id,
    wrestlerId: localId.get(id),
    status: 'approved',
    decidedAt: new Date(),
  })));
  if (finished) await tournament.update({ championId: localId.get(championExternal) });

  const year = String(today).slice(0, 4);
  await PointEntry.bulkCreate((stats.entries || []).filter((e) => e.wins > 0 && localId.has(e.wrestler.id)).map((e) => ({
    wrestlerId: localId.get(e.wrestler.id),
    tournamentId: null,
    date: `${year}-01-01`,
    points: e.wins,
    source: 'import',
  })));

  // Өмнөх нийтийн тэмцээнүүдийг дууссан гэж харуулна. Барилдааны дэлгэрэнгүй нь зөвхөн өнөөдрийнх.
  for (const t of (home.home || []).slice(0, 8)) {
    if (t.id === scheduled.id || !t.date || t.date >= today) continue;
    await Tournament.create({
      name: clip(t.name),
      date: t.date,
      location: clip(t.arena || ''),
      size: 2,
      pointRuleId: rule.id,
      status: 'finished',
      currentRound: 0,
      confirmedRound: 0,
      finishedAt: new Date(`${t.date}T12:00:00+08:00`),
    });
  }

  const [wrestlers, matches] = await Promise.all([Wrestler.count(), Match.count()]);
  console.log(`Орлоо: ${wrestlers} бөх, ${matches} барилдаан, ${lastRound}-р даваа.`);
}

module.exports = { main, clearPublic };

if (require.main === module) {
  main()
    .then(() => sequelize.close())
    .catch((err) => {
      console.error('Импорт алдаа:', err.message);
      process.exitCode = 1;
      return sequelize.close();
    });
}
