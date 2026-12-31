// npm run altan-demo -- --sample: Алтан цомын ЗОХИОМОЛ өгөгдөл. Жинхэнэ хүн, баг, компани энд хэзээ ч орохгүй (repo нийтийн).
// Бөх, дасгалжуулагчийн нэр нь байгалийн үгээр зориуд зохиосон: жинхэнэ хүний нэртэй давхцахгүй.
const { today, addDays } = require('../services/dates');

const TEAMS = [
  ['Хөх Салхичид', 'Хөх салхи', 'ХС', '#12309B'],
  ['Улаан Хадныхан', 'Улаан хад', 'УХ', '#A3241F'],
  ['Ногоон Хөндийнхөн', 'Ногоон хөндий', 'НХ', '#1B6547'],
  ['Алтан Элсчид', 'Алтан элс', 'АЭ', '#F2D38B'], // цайвар өнгө: дээрх бичвэр нь хар болно
  ['Мөнгөн Голынхон', 'Мөнгөн гол', 'МГ', '#0E5A75'],
  ['Бор Тэнгэрийнхэн', 'Бор тэнгэр', 'БТ', '#80520F'],
  ['Ягаан Үүрийнхэн', 'Ягаан үүр', 'ЯҮ', '#7A1F3D'],
];
const FIRST = ['Салхин', 'Бороон', 'Цасан', 'Манан', 'Хадан', 'Элсэн', 'Үүлэн', 'Мөсөн'];
const SECOND = ['хүч', 'жигүүр', 'тулга', 'далавч', 'довтлого', 'нуруу', 'цахилгаан']; // баг бүрд нэг
const LETTERS = 'АБГДЖЛН';
const TITLES = ['Улсын заан', 'Улсын харцага', 'Улсын начин', 'Аймгийн арслан', 'Аймгийн заан', 'Аймгийн начин', 'Сумын заан', 'Сумын начин'];

const teams = TEAMS.map(([name, shortName, letters, color], k) => ({
  key: k,
  name,
  shortName,
  letters,
  color,
  subtitle: 'Жишээ баг',
  about: 'Энэ бол аппыг танилцуулах зохиомол баг. Бөхчүүд, дасгалжуулагчид нь ч зохиомол.',
  companies: [{ name: `Жишээ компани ${k + 1}`, since: 1990 + k }],
  coaches: [
    { name: `${LETTERS[k]}.${FIRST[k]}багш`, title: 'Улсын арслан', honored: true },
    { name: `${LETTERS[k]}.${FIRST[k]}туслах`, title: 'Улсын начин', honored: false },
  ],
  members: FIRST.map((first, i) => ({ name: `${LETTERS[k]}.${first}${SECOND[k]}`, title: TITLES[(i + k) % TITLES.length], captain: i === 0 })),
}));

// 7 баг 7 тойрог: тойрог бүрд нэг баг амарч, бусад нь хос хосоороо. Хоёр баг яг нэг удаа таарна.
const pairs = (round) => [1, 2, 3].map((d) => [(round - 1 + d) % 7, (round - 1 - d + 7) % 7]);
const TIMES = ['12:00', '14:00', '16:00'];
const DAYS = [-28, -21, -14, -7, 1, 7, 14]; // тойрог бүрийн өдөр, ажиллуулсан өдрөөс
const SCORES = [
  [[14, 11], [16, 9], [10, 15]],
  [[9, 16], [15, 10], [8, 17]],
  [[13, 12], [11, 14], [18, 7]],
  [[12, 13], [17, 8], [14, 11]],
];

// Огноо нь дуудсан өдрөөс тоологдоно
function sample() {
  const all = DAYS.flatMap((days, r) => pairs(r + 1).map(([home, away], i) => ({
    round: r + 1, home, away, date: addDays(today(), days), time: TIMES[i], score: SCORES[r]?.[i],
  })));
  const live = { ...all.find((m) => !m.score), date: today() };
  return {
    season: { name: 'Жишээ улирал', rounds: 7 },
    location: 'Жишээ танхим',
    invented: true,
    teams,
    meetings: all.filter((m) => m.score),
    live,
    upcoming: all.filter((m) => !m.score && (m.round !== live.round || m.home !== live.home)),
  };
}

module.exports = sample;
