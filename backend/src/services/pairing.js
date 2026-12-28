// Оноолтын дүрэм ЗӨВХӨН энэ файлд. Холбоо дүрмээ хэлэхэд (docs/QUESTIONS.md #1, #2) эндээс өөр юм өөрчлөхгүй.
// Одоо: даваа бүрт санамсаргүй сугалаа. Тоо 2-ын зэрэгт хүрэхгүй бол 1-р даваанд зарим нь чөлөөтэй давна.
const crypto = require('crypto');
const { bad, conflict } = require('./errors');

const newSeed = () => crypto.randomInt(2 ** 32 - 1);

// mulberry32: ижил seed → ижил дараалал. Сугалааг дараа нь давтаж шалгаж болно.
function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(list, rand) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const roundsFor = (count) => Math.ceil(Math.log2(count));

// ids → [{ position, redId, blueId, bye }]. Чөлөөтэй давах бөхчүүд хамгийн сүүлийн байруудад.
function draw(ids, seed) {
  if (ids.length < 2) throw conflict('Оноолт хийхэд хамгийн багадаа 2 бөх хэрэгтэй.');
  if (new Set(ids).size !== ids.length) throw bad('Нэг бөх хоёр удаа орсон байна.');
  const order = shuffle(ids, random(seed));
  const byes = 2 ** roundsFor(ids.length) - ids.length;
  const paired = order.length - byes;
  const matches = [];
  for (let i = 0; i < paired; i += 2) matches.push({ redId: order[i], blueId: order[i + 1], bye: false });
  for (const id of order.slice(paired)) matches.push({ redId: id, blueId: null, bye: true });
  return matches.map((m, i) => ({ position: i + 1, ...m }));
}

// Хоёр бөхийн байрыг солино. Өөрчлөгдсөн барилдаануудыг буцаана (оролтыг өөрчлөхгүй).
function swap(matches, a, b) {
  if (a === b) throw bad('Хоёр өөр бөх сонгоно уу.');
  const has = (m, id) => m.redId === id || m.blueId === id;
  if (![a, b].every((id) => matches.some((m) => has(m, id)))) throw bad('Сонгосон бөх энэ даваанд алга.');
  const other = (id) => (id === a ? b : id === b ? a : id);
  return matches.filter((m) => has(m, a) || has(m, b))
    .map((m) => ({ ...m, redId: other(m.redId), blueId: other(m.blueId) }));
}

module.exports = { newSeed, random, shuffle, roundsFor, draw, swap };
