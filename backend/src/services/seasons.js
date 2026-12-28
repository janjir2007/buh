// "Энэ жил"-ийн дүрэм нэг газар: энэ жилийн өгөгдөл хараахан байхгүй бол өгөгдөлтэй хамгийн сүүлийн жил.
// Хариу бүрт year-ийг хамт өгнө, апп "2026 оны чансаа" гэж харуулна.
const { today } = require('./dates');

const currentYear = () => Number(today().slice(0, 4));

// years: өгөгдөлтэй жилүүд. Ирээдүйн жилийг тооцохгүй. Юу ч байхгүй бол энэ жил.
function pickYear(years, current = currentYear()) {
  const past = years.filter((y) => y <= current);
  return past.length ? Math.max(...past) : current;
}

module.exports = { currentYear, pickYear };
