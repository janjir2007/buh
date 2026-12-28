// demo-data.json-д байхгүй, дизайн дээрх нэмэлт demo мэдээлэл. Бүгд зохиомол.
module.exports = {
  // Цол, болзол: docs/QUESTIONS.md #5 (холбоо батлаагүй, хүснэгтээс өөрчилнө)
  titles: [
    ['sum', 'Сумын начин'], ['sum', 'Сумын заан'],
    ['aimag', 'Аймгийн начин'], ['aimag', 'Аймгийн харцага'], ['aimag', 'Аймгийн заан'], ['aimag', 'Аймгийн арслан'],
    ['uls', 'Улсын начин', 5], ['uls', 'Улсын харцага', 6], ['uls', 'Улсын заан', 7], ['uls', 'Улсын гарьд', 8],
    ['uls', 'Улсын арслан', null, 'Улсын наадамд түрүүлнэ'],
    ['uls', 'Улсын аварга', null, 'Улсын наадамд хоёр дахь удаагаа түрүүлнэ'],
  ].map(([level, name, naadamRounds = null, requirement], i) => ({
    level, name, order: (i + 1) * 10, naadamRounds, requirement: requirement ?? (naadamRounds ? `Улсын наадамд ${naadamRounds} давна` : ''),
  })),

  // Түлхүүр нь demo-data.json-ийн no. season: импортын дүн, өнөөдрийн барилдаан нэмэгдээд дизайнтай тэнцэнэ
  profiles: {
    2: {
      fields: { sum: 'Тариалан', club: 'Их Тал', sportsCommittee: 'Тэнгэр', birthDate: '1997-05-10', height: 186, weight: 128 },
      season: { wins: 57, losses: 14 }, // + өнөөдөр 4 = 61-14
      titles: { 2025: 'Улсын гарьд', 2023: 'Улсын заан', 2021: 'Улсын харцага', 2019: 'Улсын начин', 2017: 'Аймгийн арслан', 2015: 'Сумын заан' },
      naadam: { 2026: 6, 2025: 8, 2023: 7, 2021: 6, 2019: 5 },
    },
    4: {
      fields: { sum: 'Галуут', club: 'Их Тал', height: 184, weight: 118 },
      season: { wins: 35, losses: 16 }, // + өнөөдөр 3 = 38-16
      titles: { 2022: 'Аймгийн арслан', 2020: 'Аймгийн заан', 2018: 'Сумын заан' },
      naadam: { 2026: 3 },
    },
  },
  cutouts: { 4: 'cutout-khasbaatar.webp', 5: 'cutout-undrakhbileg.webp' },

  viewer: { name: 'Тэмүүлэн', phone: '88110001', follows: [3, 2, 8] },
  wrestlerUser: { no: 4, phone: '88110000' },

  location: 'Бөхийн өргөө, Улаанбаатар',
  liveClockSeconds: 504,
  // Өдрүүд seed ажиллуулсан өдрөөс
  winter: { name: 'Өвлийн баярын барилдаан', in: 12, opens: -7, closes: 9, size: 128 },
  spring: { name: 'Хаврын цом', in: 75, opens: 49, closes: 70, size: 256 },
  winterPending: [14, 12, 15],
  winterApprovedFrom: 17, // 17-64: зөвшөөрсөн
};
