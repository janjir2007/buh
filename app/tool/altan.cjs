// Алтан цомын дэлгэцүүд. Өгөгдлийг админы API-аар үүсгэнэ: бүх баг, хүний нэр ЗОХИОМОЛ.
// Жинхэнэ баг, хүний нэрийг энд хэзээ ч бичихгүй (repo нийтийн). Дизайнтай байрлалаар нь зэрэгцүүлнэ, нэрээр нь биш.
const TEAMS = [
  ["Хөх салхи", null, "ХС", "#12309B"],
  ["Алтан тал Интернэшнл", "Алтан тал", "АТ", "#80520F"],
  ["Цагаан суврага", null, "ЦС", "#1B6547"],
  ["Улаан хад", null, "УХ", "#A3241F"],
  ["Мөнгөн гол Энержи", "Мөнгөн гол", "МГ", "#0E5A75"],
  ["Тэнгэрийн хаяа", null, "ТХ", "#7A1F3D"],
  ["Шаргал элс", null, "ШЭ", "#F2D38B"], // цайвар өнгө: дээрх бичвэр нь хар болно
];
const NAMES = ["Болдхүү", "Ганзориг", "Дөлгөөн", "Есүхэй", "Мөнхсаруул", "Нямбилэг", "Отгонхүү", "Санчирбат"];
const LETTERS = "БГДЖЛНТ";
// Лигийн өмнөх дүн: [тойрог, хожсон, хожигдсон, хожсоных нь оноо]
const PAST = [
  [1, 1, 2, 14], [1, 3, 6, 15], [1, 4, 7, 16], [2, 1, 4, 17], [2, 2, 6, 17], [2, 3, 5, 14], //
  [3, 1, 5, 18], [3, 2, 7, 15], [3, 4, 3, 13], [4, 1, 7, 17], [4, 5, 4, 15],
];
const day = (n) => new Date(Date.now() + (8 + 24 * n) * 3600e3).toISOString().slice(0, 10); // Улаанбаатарын өдөр

async function makeSeason(admin) {
  const post = (url, body) => admin("POST", `/altan${url}`, body);
  const titles = await admin("GET", "/titles");
  const list = Array.isArray(titles) ? titles : titles.items;
  const season = await post("/seasons", { name: "Жишээ улирал", rounds: 7 });
  const teams = [];
  for (const [i, [name, shortName, letters, color]] of TEAMS.entries()) {
    const e = await post(`/seasons/${season.id}/teams`, {
      name, shortName, letters, color, subtitle: `${name}, найзуудынх нь баг`, about: `${name} бол зөвхөн зураг авахад зориулсан зохиомол баг.`, companies: [{ name: "Зохиомол нэг", since: 1951 }, { name: "Зохиомол хоёр", since: 1987 }],
    });
    const people = [];
    for (const [k, n] of NAMES.entries()) people.push(await admin("POST", "/wrestlers", { name: `${LETTERS[i]}.${n}`, aimag: "Төв", titleId: list[(i + k) % list.length].id }));
    await post(`/entries/${e.id}/coaches`, { name: `${LETTERS[i]}.Багшхүү`, title: list.at(-1).name, honored: true });
    await post(`/entries/${e.id}/coaches`, { name: `${LETTERS[i]}.Туслахбат`, title: list[0].name });
    teams.push(await admin("PUT", `/altan/entries/${e.id}/members`, { wrestlerIds: people.map((w) => w.id), captainId: people[0].id }));
  }
  await post(`/seasons/${season.id}/start`);
  return { season, teams };
}

const add = (admin, { season, teams }, round, a, b, on, more) => admin("POST", `/altan/seasons/${season.id}/meetings`, {
  stage: "league", round, homeId: teams[a - 1].id, awayId: teams[b - 1].id, date: day(on), time: on > 0 ? "14:00" : "00:00", location: "Жишээ танхим", ...more,
});

async function past(admin, made) {
  for (const [i, [round, a, b, score]] of PAST.entries()) {
    const m = await add(admin, made, round, a, b, i - 40);
    await admin("POST", `/altan/meetings/${m.id}/score`, { homeScore: score, awayScore: 25 - score, seenNo: null });
  }
}

const meeting = (admin, id) => admin("GET", `/altan/meetings/${id}`);

// Уулзалтыг эхлүүлж, эхний бөхчүүдээр барилдуулна. homeWins: эхний багийн хожих барилдаанууд (0-ээс)
async function play(admin, made, m, count, homeWins) {
  const five = (id) => made.teams.find((t) => t.id === id).members.slice(0, 5).map((w) => w.id);
  if (m.status === "scheduled") {
    await admin("PUT", `/altan/meetings/${m.id}/lineup`, { home: five(m.homeId), away: five(m.awayId) });
    await admin("POST", `/altan/meetings/${m.id}/start`);
  }
  const { bouts } = await meeting(admin, m.id);
  for (const [i, b] of bouts.entries()) if (i < count && b.status !== "done") await admin("POST", `/altan/bouts/${b.id}/result`, { winnerId: (homeWins(i) ? b.home : b.away).id });
}

async function altan({ admin, open, tap, shot, each, see, wait, button, offline, block, hang, unblock, compare }) {
  const cup = async () => {
    await open();
    await tap("Алтан цом");
    await wait(900);
  };
  const back = async () => {
    await tap("Буцах");
    await wait(700);
  };
  // Доор байгаа мөрийг хүртэл гүйлгээд дарна
  const press = (name) => each(async ({ page, width, height }) => {
    const row = button(page, name, false);
    for (let i = 0; i < 40; i++) {
      const box = await row.boundingBox({ timeout: 500 }).catch(() => null);
      if (box && box.y > 40 && box.y + Math.min(box.height, 60) < height - 115) break;
      await page.mouse.move(width / 2, height / 2);
      await page.mouse.wheel(0, 100);
      await wait(200);
    }
    await row.click({ position: { x: 20, y: 20 } });
    await wait(900);
  });

  await cup();
  await see("Улирал хараахан эхлээгүй байна");
  await shot("140-altan-no-season");
  const made = await makeSeason(admin);
  await cup();
  await see("Уулзалт хараахан товлогдоогүй байна");
  await shot("141-altan-no-meetings", { rest: true });

  await past(admin, made);
  await cup();
  await shot("142-altan-nothing-live", { rest: true });
  const live = await add(admin, made, 5, 5, 6, 0);
  await add(admin, made, 6, 4, 6, 16);
  await add(admin, made, 6, 1, 3, 17);
  await play(admin, made, live, 15, (i) => i % 5 < 3);
  const { bouts } = await meeting(admin, live.id);
  await admin("POST", `/altan/bouts/${bouts[15].id}/start`);
  await cup();
  await see("Одоо болж байна");
  await shot("143-altan-live", { rest: true });
  await compare("143-altan-live", "AltanTsom");
  await tap("Алтан цом гэж юу вэ?");
  await wait(500);
  await shot("144-altan-rules");
  await compare("144-altan-rules", "AltanTsom-rules");
  await tap("Ойлголоо");
  await wait(400);

  // ---- Уулзалт ----
  await tap("Барилдааныг үзэх");
  await see("Одоо барилдаж байна");
  await wait(600);
  await shot("145-meeting-live", { rest: true });
  await compare("145-meeting-live", "AltanMatch");
  await admin("POST", `/altan/bouts/${bouts[15].id}/result`, { winnerId: bouts[15].home.id });
  await see("давлаа!");
  await shot("146-meeting-won");
  await compare("146-meeting-won", "AltanMatch-won");
  await press(/^Тэнгэрийн хаяа\s+6/);
  await shot("147-meeting-team-2", { rest: true });
  await compare("147-meeting-team-2", "AltanMatch-team2");
  // Зэрэг хоёр барилдаан, солигдсон бөх
  await admin("POST", `/altan/bouts/${bouts[16].id}/start`);
  await admin("POST", `/altan/bouts/${bouts[17].id}/start`);
  await admin("POST", `/altan/meetings/${live.id}/substitute`, { side: "home", outId: bouts[0].home.id, inId: made.teams[4].members[6].id, round: 5 });
  await see(bouts[17].home.name);
  await wait(5500);
  await shot("148-meeting-two-bouts", { rest: true });
  await offline(true);
  await wait(6500);
  await see("Интернэт алга");
  await shot("149-meeting-offline-line");
  await offline(false);

  // ---- Зэрэг хоёр уулзалт ----
  const second = await add(admin, made, 5, 2, 3, 0);
  await play(admin, made, second, 4, (i) => i % 2 === 0);
  await cup();
  await shot("150-altan-two-live", { rest: true });
  await play(admin, made, { ...live, status: "live" }, 25, (i) => i % 2 === 0);
  await tap("Барилдааныг үзэх");
  await see("Бүх барилдаан дууслаа");
  await shot("151-meeting-all-done");
  await admin("POST", `/altan/meetings/${live.id}/finish`);
  await see("хожлоо");
  await wait(5500);
  await shot("152-meeting-finished", { rest: true });

  // ---- Багийн хуудас ----
  await cup();
  await press(/Тэнгэрийн хаяа\s+0 хожил/);
  await see("Дараагийн барилдаан");
  await shot("153-team", { rest: true });
  await compare("153-team", "TeamAPU");
  await press(/^Улаан хад/);
  await see("Уулзалт хараахан эхлээгүй байна");
  await shot("154-meeting-scheduled");
  await back();
  await cup();
  await press(/Шаргал элс\s+0 хожил/);
  await shot("155-team-light-color", { rest: true });
  await press(/Хожигдсон/);
  await see("Зөвхөн эцсийн оноо бүртгэгдсэн");
  await shot("156-meeting-score-only");
  await cup();
  await press(/Алтан тал Интернэшнл\s+2 хожил/);
  await shot("157-team-live", { rest: true });

  // ---- Цуцалсан, дууссан улирал ----
  await cup();
  await tap("Барилдааныг үзэх");
  await see("Хэн хэдийг давсан бэ?");
  await admin("POST", `/altan/meetings/${second.id}/cancel`);
  await see("Уулзалт цуцлагдсан");
  await shot("158-meeting-cancelled");
  for (const m of await admin("GET", `/altan/seasons/${made.season.id}/meetings`)) if (m.status === "scheduled") await admin("POST", `/altan/meetings/${m.id}/cancel`);
  const final = await add(admin, made, null, 1, 2, 0, { stage: "final" });
  await admin("POST", `/altan/meetings/${final.id}/score`, { homeScore: 14, awayScore: 11, seenNo: null });
  await admin("POST", `/altan/seasons/${made.season.id}/finish`);
  await cup();
  await see("Улирал дууссан");
  await shot("159-altan-finished", { rest: true });
  await block();
  await cup();
  await shot("160-altan-no-internet");
  await unblock();
  await hang();
  await cup();
  await shot("161-altan-loading");
}

module.exports = altan;
