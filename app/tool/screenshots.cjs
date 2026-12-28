// Бүх төлвийг жинхэнэ backend, вэб build дээр зурна: app/screenshots/<хэмжээ>-<нэр>.png (git-д орохгүй).
// Эхлээд: flutter build web --debug --no-web-resources-cdn --dart-define=API_URL=http://localhost:4411
// Дараа нь: node tool/screenshots.cjs [home matches …] (өгөхгүй бол бүгд). Playwright-ийг ../admin-аас авна; buh санд хүрэхгүй.
const { run } = require("./shots.cjs");

const PARTS = {
  home: [10, async ({ admin, home, open, tap, shot, each, wait, offline, block, hang, unblock, playAll, quiet, compare }) => {
    await open();
    await shot("01-home-match-on", { rest: true });
    await tap("Бөхийн 3 энгийн дүрэм");
    await shot("02-home-rules");

    let { live } = await home();
    await admin("POST", `/matches/${live.live[0].id}/result`, { winnerId: live.live[0].red.id });
    await open();
    await shot("03-home-next-match");

    ({ live } = await home());
    await admin("POST", `/matches/${live.next[0].id}/result`, { winnerId: live.next[0].red.id });
    await open();
    await shot("04-home-round-done");

    await playAll(live.id);
    await open();
    await shot("05-home-champion");

    // Интернэт тасарсан: хуучин мэдээлэл хэвээр, дээр нь жижиг мөр
    await offline(true);
    await wait(500);
    await tap("Чансаа");
    await tap("Нүүр");
    await wait(1200);
    await shot("06-home-offline-line");
    await offline(false);

    await block();
    await open();
    await shot("07-home-no-internet");
    await unblock();
    await hang();
    await open();
    await shot("08-home-loading");
    await unblock();

    await quiet(live.id);
    await open();
    await shot("10-home-quiet", { rest: true });
    await each(({ page }) => page.getByRole("switch", { name: "Надад сануулаарай" }).click());
    await wait(700);
    await shot("11-login");
    await tap("Google-ээр нэвтрэх");
    await each(({ page }) => page.getByRole("switch", { name: "Сануулахаар тохирлоо" }).waitFor());
    await wait(4500);
    await shot("12-home-reminder-on");
    await compare("01-home-match-on", 1, 0);
    await compare("10-home-quiet", 3, 2);
    await compare("11-login", 2, 3);
  }],

  matches: [11, async ({ admin, home, open, tap, shot, wait, offline, block, hang, unblock, reply, playAll, quiet, compare }) => {
    const matches = async () => {
      await open();
      await tap("Барилдаан");
      await wait(300);
    };
    // Дизайнтай ижил 8:24 минут
    let { live } = await home();
    await matches();
    await shot("20-now-match-on", { rest: true });
    await tap("Дүн");
    await wait(500);
    await shot("21-results-running", { rest: true });
    await tap("3-р даваа");
    await wait(500);
    await shot("22-results-round-3");
    await tap("1-р даваа");
    await wait(500);
    await shot("23-results-round-1", { rest: true });
    await tap("6-р даваа");
    await shot("24-results-not-started");
    await offline(true);
    await wait(300);
    await tap("2-р даваа");
    await wait(500);
    await shot("25-results-no-internet");
    await tap("3-р даваа");
    await wait(5500);
    await shot("26-results-offline-line");
    await offline(false);

    await admin("POST", `/matches/${live.next[0].id}/start`);
    await matches();
    await shot("27-now-two-mats");
    for (const m of (await home()).live.live) await admin("POST", `/matches/${m.id}/result`, { winnerId: m.red.id });
    await matches();
    await shot("28-now-round-done");
    const t = await admin("GET", `/tournaments/${live.id}?round=current`);
    await admin("POST", `/tournaments/${live.id}/confirm-round`, { round: t.currentRound, drawKey: t.drawKey });
    await matches();
    await shot("29-now-next-match");
    await playAll(live.id);
    await matches();
    await shot("30-now-champion");

    await block();
    await matches();
    await shot("31-now-no-internet");
    await unblock();
    await hang();
    await matches();
    await shot("32-now-loading");
    await unblock();

    await quiet(live.id);
    await matches();
    await shot("33-now-quiet");
    await tap("Дүн");
    await wait(500);
    await shot("34-results-finished");
    await reply("/home", { ...await home(), lastChampion: null });
    await matches();
    await tap("Дүн");
    await shot("35-results-empty");
    await compare("20-now-match-on", 1, 1);
    await compare("22-results-round-3", 1, 2);
  }],

  wrestlers: [12, async ({ home, open, tap, shot, each, wait, block, hang, unblock, offline, login, type, reply, compare }) => {
    const list = async () => {
      await open();
      await tap("Бөхчүүд");
      await wait(700);
    };
    await login("88110001");
    await list();
    await shot("40-wrestlers", { rest: true });
    await type("Бөхийн нэр, аймгаар хайх", "батс");
    await wait(900);
    await shot("41-wrestlers-search");
    await type("Бөхийн нэр, аймгаар хайх", "йййй");
    await wait(900);
    await shot("42-wrestlers-none");
    await tap("Бүх бөхийг харах");
    await wait(600);
    await tap("Дагасан");
    await wait(600);
    await shot("43-wrestlers-followed");
    await tap("Бүгд");

    const w = (await home()).ranking.top[0].wrestler;
    const openW = async () => {
      await each(({ page }) => page.getByRole("button", { name: new RegExp(`^${w.name}\\s`) }).first().click());
      await wait(900);
    };
    await openW();
    await shot("44-wrestler-record", { rest: true });
    await tap("Намтар");
    await shot("45-wrestler-bio", { rest: true });
    await offline(true);
    await wait(300);
    await tap("Амжилт");
    await wait(15500);
    await shot("46-wrestler-offline-line");
    await offline(false);
    await reply(`/wrestlers/${w.id}`, { ...w, season: { year: 2026, bouts: 0, wins: 0, losses: 0 } });
    await list();
    await openW();
    await shot("47-wrestler-empty");
    await block();
    await list();
    await shot("48-wrestlers-no-internet");
    await unblock();
    await hang();
    await list();
    await shot("49-wrestlers-loading");
    await compare("40-wrestlers", 1, 3);
    await compare("44-wrestler-record", 2, 0);
    await compare("45-wrestler-bio", 3, 1);
  }],

  ranking: [13, async ({ open, tap, shot, each, wait, block, hang, unblock, offline, reply, compare }) => {
    const ranking = async () => {
      await open();
      await tap("Чансаа");
      await wait(700);
    };
    await ranking();
    await shot("50-ranking", { rest: true });
    await each(({ page }) => page.getByRole("button", { name: /^4\s/ }).first().click());
    await wait(700);
    await shot("51-ranking-history");
    await offline(true);
    await wait(300);
    await each(({ page }) => page.getByRole("button", { name: /^6\s/ }).first().click());
    await wait(500);
    await shot("52-ranking-history-no-internet");
    await tap("Онооны дүрэм");
    await wait(500);
    await shot("53-rules-no-internet");
    await offline(false);
    await tap("Дахин оролдох");
    await wait(700);
    await shot("54-rules", { rest: true });
    await each(({ page }) => page.getByRole("button", { name: /цолтой бөх/ }).first().click());
    await wait(500);
    await shot("55-rules-pick");
    await ranking();
    await tap("Аймгийн");
    await wait(700);
    await shot("56-ranking-aimag");
    await reply("/ranking?page=1&limit=50", { year: 2026, currentYear: 2027, items: [], total: 0, page: 1, pages: 0 });
    await ranking();
    await shot("57-ranking-empty");
    await block();
    await ranking();
    await shot("58-ranking-no-internet");
    await unblock();
    await hang();
    await ranking();
    await shot("59-ranking-loading");
    await compare("50-ranking", 2, 2);
    await compare("54-rules", 3, 0);
  }],
};

(async () => {
  const names = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(PARTS);
  // Хоёр хоёроор: бүгдийг зэрэг асаавал компьютер ачаалалтай болно
  const queue = [...names];
  const worker = async () => {
    for (let name; (name = queue.shift());) {
      if (!PARTS[name]) throw new Error(`Ийм хэсэг алга: ${name}. ${Object.keys(PARTS).join(", ")}`);
      await run(...PARTS[name]).then(() => console.log(`${name}: бэлэн, гадаад хүсэлт 0`), (e) => {
        console.error(`${name}:`, e.message.slice(0, 1500), e.stack?.split("\n").find((l) => l.includes("screenshots.cjs")));
        process.exitCode = 1;
      });
    }
  };
  await Promise.all([worker(), worker()]);
})();
