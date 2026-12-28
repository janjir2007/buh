// Нийтийн хариуны хэлбэр. Зөвхөн энд нэрлэсэн талбар гарна: утас, userId, хувийн зураг хэзээ ч орохгүй.
const { NO_TITLE } = require('../config/constants');
const { today } = require('./dates');
const { roundsFor } = require('./pairing');

const titleView = (t) => (t ? { id: t.id, name: t.name, level: t.level } : { id: null, name: NO_TITLE, level: null });

const card = (w) => (w ? {
  id: w.id, name: w.name, title: titleView(w.title), aimag: w.aimag, photo: w.photo,
} : null);

const matchView = (m) => ({
  id: m.id,
  round: m.round,
  position: m.position,
  status: m.status,
  bye: m.bye,
  red: card(m.red),
  blue: card(m.blue),
  winnerId: m.winnerId,
  startedAt: m.startedAt,
  finishedAt: m.finishedAt,
});

const daysBetween = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000);

// Нийтлэгдсэн ч бүртгэлийн өдөр нь болоогүй бол opensLater (Удахгүй нээгдэнэ)
function registrationState(t, day = today()) {
  if (t.status !== 'registration') return 'closed';
  if (t.registrationOpensAt && day < t.registrationOpensAt) return 'opens_later';
  if (day > (t.registrationClosesAt ?? t.date)) return 'closed';
  return 'open';
}

const tournamentView = (t) => ({
  id: t.id,
  name: t.name,
  date: t.date,
  daysLeft: Math.max(0, daysBetween(today(), t.date)),
  location: t.location,
  size: t.size,
  rounds: roundsFor(t.size),
  status: t.status,
  currentRound: t.currentRound,
  // false: дараагийн давааны оноолтыг холбоо хараахан батлаагүй, өрсөлдөгчид удахгүй тодорно
  roundConfirmed: t.confirmedRound >= t.currentRound,
  registration: registrationState(t),
  registrationOpensAt: t.registrationOpensAt,
  registrationClosesAt: t.registrationClosesAt,
  champion: card(t.champion),
});

function age(birthDate, day = today()) {
  if (!birthDate) return null;
  return Number(day.slice(0, 4)) - Number(birthDate.slice(0, 4)) - (day.slice(5) < birthDate.slice(5) ? 1 : 0);
}

const bio = (w) => ({
  ...card(w),
  cutout: w.cutout,
  sum: w.sum,
  club: w.club,
  sportsCommittee: w.sportsCommittee,
  birthYear: w.birthDate ? Number(w.birthDate.slice(0, 4)) : null,
  age: age(w.birthDate),
  height: w.height,
  weight: w.weight,
});

module.exports = { titleView, card, matchView, tournamentView, registrationState, bio, age };
