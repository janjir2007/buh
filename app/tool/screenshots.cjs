// Бүх төлвийг жинхэнэ backend, вэб build дээр зурна: app/screenshots/<хэмжээ>-<нэр>.png (git-д орохгүй).
// Эхлээд: flutter build web --debug --no-web-resources-cdn --dart-define=API_URL=http://localhost:4411
// Дараа нь: node tool/screenshots.cjs [home matches …] (өгөхгүй бол бүгд). Playwright-ийг ../admin-аас авна; buh санд хүрэхгүй.
const path = require("path");
const { run } = require("./shots.cjs");
const altan = require("./altan.cjs");

const PARTS = {
  home: [10, async ({ admin, home, open, tap, link, top, shot, each, wait, offline, block, hang, unblock, playAll, quiet, compare }) => {
    await open();
    await shot("01-home-match-on", { rest: true });
    await tap("Алтан цом");
    await shot("13-altan-tsom");
    await tap("Тасалбар");
    await shot("14-tickets");
    await tap("Би"); // зочин: эхлээд нэвтрэх
    await wait(700);
    await shot("15-me-signed-out");
    await tap("Алгасах");
    await wait(600);
    await shot("16-back-to-tickets");
    await tap("Нүүр");
    await wait(300);
    await link("Бөхийн 3 энгийн дүрэм");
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
    await link("Чансаа");
    await wait(600);
    await tap("Нүүр");
    await top();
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
    await compare("01-home-match-on", "Main");
    await compare("10-home-quiet", "HomeQuiet");
    await compare("11-login", "Login");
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
    await compare("20-now-match-on", "Live");
    await compare("22-results-round-3", "Pairings");
  }],

  wrestlers: [12, async ({ home, open, tap, link, shot, each, wait, block, hang, unblock, offline, login, type, reply, compare }) => {
    const list = async () => {
      await open();
      await link("Бөхчүүд");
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
    await compare("40-wrestlers", "Search");
    await compare("44-wrestler-record", "Wrestler");
    await compare("45-wrestler-bio", "WrestlerBio");
  }],

  ranking: [13, async ({ open, tap, link, top, shot, each, wait, block, hang, unblock, offline, reply, compare }) => {
    const ranking = async () => {
      await open();
      await link("Чансаа");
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
    await top(); // нээсэн мөр рүү гүйлгэсэн байж болно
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
    await compare("50-ranking", "Ranking");
    await compare("54-rules", "Rules");
  }],

  me: [14, async ({ open, tap, shot, wait, block, hang, unblock, offline, login, bottom, compare }) => {
    const me = async () => {
      await open();
      await tap("Би");
      await wait(900);
    };
    await login("88110001");
    await me();
    await shot("60-me", { rest: true });
    await compare("60-me", "Me");
    await bottom();
    await tap("Бүртгэл устгах");
    await wait(400);
    await shot("61-me-delete");
    await tap("Болих");
    await wait(400);
    await offline(true);
    await wait(15500);
    await shot("62-me-offline-line");
    await offline(false);
    await block();
    await me();
    await shot("63-me-no-internet");
    await unblock();
    await hang();
    await me();
    await shot("64-me-loading");
  }],

  account: [15, async ({ photoShown, open, tap, shot, each, wait, type, bottom }) => {
    await open();
    // Хэмжээ бүр өөрийн дугаараар бүртгүүлнэ
    await tap("Би"); // зочин: нэвтрэх
    await wait(600);
    await tap("Бүртгүүлэх");
    await wait(300);
    await tap("Бүртгүүлэх");
    await shot("65-register-errors", { rest: true });
    await type("Нэр", "Г.Даваадорж");
    await type("Утасны дугаар", (width) => `77000${width}`);
    await type("Нууц үг", "password-1");
    await shot("66-register", { rest: true });
    await tap("Бүртгүүлэх");
    await wait(900);
    await type("Код", "1234");
    await shot("67-register-code", { rest: true });
    await tap("Баталгаажуулах");
    await each(({ page }) => page.getByRole("button", { name: "Бөх нэмэх", exact: true }).waitFor());
    await wait(700);
    await shot("68-me-new", { rest: true });

    await bottom();
    await tap(/^Би бөх/, false);
    await wait(600);
    await tap("Хүсэлт илгээх");
    await shot("69-join-errors", { rest: true });
    await type("Овог, нэр", "Г.Даваадорж");
    await tap(/Аймгаа сонгоно уу/, false);
    await wait(500);
    await shot("70-join-aimag");
    await tap("Баянхонгор");
    await wait(400);
    await each(async ({ page }) => {
      const chooser = page.waitForEvent("filechooser");
      await page.getByRole("button", { name: /Бөхийн үнэмлэхийн зураг/ }).first().click();
      await (await chooser).setFiles(require("path").join(__dirname, "..", "assets", "images", "steppe.jpg"));
    });
    await photoShown(/Бөхийн үнэмлэхийн зураг/);
    await shot("71-join-ready", { rest: true });
    await tap("Хүсэлт илгээх");
    await each(({ page }) => page.getByRole("button", { name: "Ойлголоо" }).waitFor());
    await shot("72-join-sent");
    await tap("Ойлголоо");
    await wait(900);
    await shot("73-me-pending", { rest: true });
    await bottom();
    await tap("Гарах");
    await wait(500);
    await tap("Би"); // зочин: нэвтрэх
    await wait(500);
    await tap("Нууц үг мартсан?");
    await type("Утасны дугаар", "88110001");
    await shot("74-reset");
    await tap("Код авах");
    await wait(900);
    await shot("75-reset-code", { rest: true });
  }],
  // Дагасан бөх ялахад: жинхэнэ дүн, буцаалт, хоёр бөх, финал
  winner: [16, async ({ admin, home, open, tap, link, shot, each, wait, login, db, compare, bottom }) => {
    const follow = (...ids) => db(`const u = await db.User.findOne({ where: { phone: "88110001" } });
      await db.Follow.destroy({ where: { userId: u.id } });
      await db.Follow.bulkCreate(${JSON.stringify(ids)}.map((wrestlerId) => ({ userId: u.id, wrestlerId })));`);
    const texts = (page) => page.locator("flt-semantics-host").innerText();
    const see = (text) => each(({ page, width }) => page.waitForFunction((t) => document.querySelector("flt-semantics-host")?.innerText.includes(t), text, { timeout: 12_000 })
      .catch(async () => { throw new Error(`${width}: "${text}" гарсангүй: ${(await texts(page)).slice(0, 300)}`); }));
    const gone = () => each(({ page }) => page.waitForFunction(() => !/Яллаа!|Түрүүллээ!/.test(document.querySelector("flt-semantics-host").innerText), null, { timeout: 12_000 }));
    const { live } = await home();
    const [a, b] = [live.live[0], live.next[0]];
    const win = (m) => admin("POST", `/matches/${m.id}/result`, { winnerId: m.red.id });
    await login("88110001");
    follow(a.red.id, b.red.id);
    await open();
    await link("Чансаа"); // Нүүр, Барилдаанаас өөр таб
    await win(a);
    await see("Яллаа!");
    await shot("80-winner");
    await compare("80-winner", "Winner");
    await admin("POST", `/matches/${a.id}/undo`);
    await gone();
    await win(b);
    await see(b.red.name);
    await win(a); // нэг удаа гарсан тул дахин гарахгүй
    await wait(7000);
    await tap("Хаах");
    await gone();

    // Финал хүртэл тоглоно; финалын бөхийг дагаад, апп нээлттэй байхад нь дуусгана
    for (;;) {
      const t = await admin("GET", `/tournaments/${live.id}?round=current`);
      if (!t.roundConfirmed) await admin("POST", `/tournaments/${live.id}/confirm-round`, { round: t.currentRound, drawKey: t.drawKey });
      const left = t.rounds[0].matches.filter((m) => m.status !== "done");
      if (t.rounds[0].matches.length === 1) {
        follow(left[0].red.id);
        await open();
        await wait(1500);
        if (await each(({ page }) => texts(page)).then((all) => all.some((x) => x.includes("Яллаа!")))) throw new Error("Хуучин ялалт гарлаа");
        await win(left[0]);
        await admin("POST", `/tournaments/${live.id}/finish`);
        break;
      }
      for (const m of left) await win(m);
    }
    await see("Түрүүллээ!");
    await shot("81-winner-final");
    await tap("Тэмцээний дүн");
    await gone();
    await shot("82-winner-to-results");

    // Финал дууссан ч ажилтан тэмцээнийг дуусгаагүй байх үе
    db(`await db.Tournament.update({ status: "live", finishedAt: null }, { where: { id: ${live.id} } });`);
    await open();
    await wait(1500);
    await bottom();
    await see("Түрүүлсэн");
    await shot("83-champion-home");
    await tap("Би");
    await see("Түрүүлсэн");
    await shot("84-champion-me");
  }],
  // Бөхийн нүүр: 4 төлөв, "Ирлээ" админд хүртэл, интернэтгүй, эрх хаагдах
  bukh: [17, async ({ admin, home, db, open, tap, shot, each, wait, login, block, hang, unblock, offline, reply, quiet, compare, see }) => {
    const { live } = await home();
    const mine = live.next[0];
    const me = mine.red.name === "Ж.Хасбаатар" ? mine.red : mine.blue;
    const readyAt = async () => {
      const t = await admin("GET", `/tournaments/${live.id}?round=current`);
      const m = t.rounds[0].matches.find((x) => x.id === mine.id);
      return m.red.id === me.id ? m.redReadyAt : m.blueReadyAt;
    };
    await login("88110000");
    await wait(1500);
    await shot("90-bukh-match", { rest: true });
    await compare("90-bukh-match", "WrMatch");

    // Хариу ирэхгүй байхад илгээсэн гэж харуулахгүй
    await hang();
    await tap("Би танхимд ирлээ");
    await shot("91-bukh-sending");
    if (await readyAt()) throw new Error("Ирээгүй байхад Ирсэн");
    await open(); // саатуулсан хүсэлт хуудастай хамт алга болно
    await unblock();
    await see("Дараагийнх нь та", 20_000);
    await offline(true);
    await wait(300);
    await tap("Би танхимд ирлээ");
    await see("тодорхойгүй");
    await shot("92-bukh-offline");
    await offline(false);
    await open();
    await tap("Би танхимд ирлээ");
    await see("Таныг бэлэн гэж мэдлээ");
    await shot("93-bukh-arrived");
    if (!await readyAt()) throw new Error("Админд Ирсэн гарсангүй");
    await tap("Болих");
    await see("Би танхимд ирлээ");
    if (await readyAt()) throw new Error("Болих админд хүрсэнгүй");

    await block();
    await open();
    await shot("94-bukh-open-no-internet");
    await unblock();
    await tap("Дахин оролдох");
    await see("Дараагийнх нь та");

    await admin("POST", `/matches/${mine.id}/result`, { winnerId: me.id });
    await see("Та яллаа!");
    await shot("95-bukh-won", { rest: true });
    await compare("95-bukh-won", "WrMatchWon");
    await tap("Тэмцээний явцыг харах");
    await wait(900);
    await shot("96-bukh-live");
    await tap("Буцах");

    await admin("POST", `/matches/${live.live[0].id}/result`, { winnerId: live.live[0].red.id });
    let t = await admin("GET", `/tournaments/${live.id}?round=current`);
    await admin("POST", `/tournaments/${live.id}/confirm-round`, { round: t.currentRound, drawKey: t.drawKey });
    await see("Би танхимд ирлээ");
    t = await admin("GET", `/tournaments/${live.id}?round=current`);
    const next = t.rounds[0].matches.find((m) => m.red.id === me.id || m.blue?.id === me.id);
    await shot("97-bukh-round-5");
    await admin("POST", `/matches/${next.id}/result`, { winnerId: next.red.id === me.id ? next.blue.id : next.red.id });
    await see("Өнөөдөр 4 давлаа");
    await shot("98-bukh-out", { rest: true });

    // Хоёр өдрийн тэмцээн: эхний 2 даваа өчигдөр, дараа нь бүгд өчигдөр (тэмцээн дуусаагүй хэвээр)
    const yesterday = (where) => db(`await db.Match.update({ finishedAt: new Date(Date.now() - 24 * 3600e3) }, { where: { tournamentId: ${live.id}, status: "done"${where} } });`);
    yesterday(", round: [1, 2]");
    await see("Энэ тэмцээнд 4 давлаа", 35_000);
    await shot("98-bukh-out-two-days");
    yesterday("");
    await see("Дараагийн тэмцээн", 35_000);

    await quiet(live.id);
    await open();
    await wait(600);
    await shot("99-bukh-home", { rest: true });
    await compare("99-bukh-home", "WrHome");
    await tap("Бүртгүүлэх");
    await wait(900);
    await shot("100-bukh-entry");
    // Дэвсгэргүй зураггүй, нэг ч даваагүй
    await reply("/bukh/home", { wrestler: { ...me, cutout: null }, state: "out", round: 1, beatenToday: [], tournament: live });
    await open();
    await wait(600);
    await shot("101-bukh-out-none");
    await reply("/bukh/home", { wrestler: { ...me, cutout: null }, state: "match_day", round: 1, beatenToday: [], tournament: live, ahead: 3, now: [], readyAt: null, match: { id: 1, status: "pending", opponent: mine.blue } });
    await open();
    await wait(600);
    await shot("102-bukh-no-cutout");
    await tap("Би");
    await shot("103-bukh-me");

    await admin("DELETE", `/wrestlers/${me.id}/user`);
    await see("Таны бөхийн эрх хаагдсан байна", 35_000);
    await shot("104-bukh-removed");
  }],
  // Апп → жинхэнэ админ хуудас → апп: хүсэлт бүр татгалзсан, зөвшөөрсөн. Үйлдлийг 390 дээр хийж, 360 нь мөн харна.
  requests: [18, async ({ photoShown, admin, API, STAFF, staff, pages, shot, tap, type, wait, login, see, button, each, compare, demoPassword }) => {
    const me = pages[0].page, name = "Ж.Хасбаатар";
    const press = async (text, exact) => { await button(me, text, exact).click(); await wait(500); };
    // Табаас гараад буцахад шууд шинэчилнэ
    const reload = async (tab) => { await tap("Нүүр"); await wait(300); await tap(tab); await wait(900); };
    const decide = async (tab, approve, reason) => {
      await staff.goto(`${STAFF}/requests?tab=${tab}`);
      const row = staff.locator(".list li", { hasText: name }).first();
      await row.waitFor();
      if (approve) await row.getByRole("button", { name: "Зөвшөөрөх" }).click();
      else {
        await row.getByRole("button", { name: "Татгалзах" }).click();
        const dialog = staff.getByRole("dialog");
        await dialog.getByLabel(/Шалтгаан/).fill(reason);
        await dialog.getByRole("button", { name: "Татгалзах" }).click();
      }
      await row.waitFor({ state: "detached" });
    };
    await login("88110000");

    // ---- Тэмцээнд орох ----
    const winter = (await admin("GET", "/tournaments")).items.find((t) => t.name === "Өвлийн баярын барилдаан");
    const inIt = async () => (await admin("GET", `/tournaments/${winter.id}/entries?limit=100&status=approved`)).items.filter((e) => e.wrestler.name === name).map((e) => e.status);
    await tap("Тэмцээн");
    await see("Бүртгүүлэх");
    await shot("110-signup", { rest: true });
    await press("Бүртгүүлэх");
    await see("Хүсэлт илгээлээ", 12_000, me);
    await reload("Тэмцээн");
    await shot("111-signup-sent");
    await compare("111-signup-sent", "WrSignup");
    await decide("entries", false, "Эмчийн үзлэгт ороогүй байна");
    await reload("Тэмцээн");
    await see("Эмчийн үзлэгт ороогүй байна");
    await shot("112-signup-rejected");
    await press("Бүртгүүлэх");
    await see("Хүсэлт илгээлээ", 12_000, me);
    await decide("entries", true);
    await reload("Тэмцээн");
    await see("Зөвшөөрсөн");
    await shot("113-signup-approved", { rest: true });
    await tap("Болих");
    await see("Тэмцээнээс болих уу?");
    await shot("114-signup-confirm");
    await tap("Үгүй, барилдана");
    if (!(await inIt()).includes("approved")) throw new Error("Үгүй гэхэд хасагдсан");
    await press("Болих");
    await press("Тийм, болино");
    await see("Бүртгүүлэх", 12_000, me);
    if ((await inIt()).includes("approved")) throw new Error("Болих админд хүрсэнгүй");
    await press("Бүртгүүлэх");
    await see("Хүсэлт илгээлээ", 12_000, me);
    await decide("entries", true);
    await admin("POST", `/tournaments/${winter.id}/close`);
    await admin("POST", `/tournaments/${winter.id}/draw`);
    await reload("Тэмцээн");
    await see("холбоонд хандана уу");
    await shot("115-signup-drawn");

    // ---- Миний мэдээлэл: seed-д жин 118 → 121 хүлээгдэж байгаа ----
    const open = async () => (await (await fetch(`${API}/api/app/wrestlers/${id}`)).json());
    const id = (await admin("GET", `/wrestlers?q=${encodeURIComponent(name)}`)).items[0].id;
    await tap("Би");
    await see("118 кг, шинэ 121 кг");
    await shot("116-profile", { rest: true });
    await compare("116-profile", "WrProfile");
    await decide("profiles", false, "Эмчийн бичиг хавсаргана уу");
    await reload("Би");
    await see("Татгалзсан (121 кг): Эмчийн бичиг хавсаргана уу");
    if ((await open()).weight !== 118) throw new Error("Татгалзсан жин нийтлэгдсэн");
    await shot("117-profile-rejected");
    await tap("Өндөр засах");
    await wait(500);
    await shot("118-profile-edit");
    await type("Өндөр, см", "186", me);
    await press("Илгээх");
    await see("184 см, шинэ 186 см", 12_000, me);
    if ((await open()).height !== 184) throw new Error("Зөвшөөрөхөөс өмнө нийтлэгдсэн");
    await decide("profiles", true);
    await button(pages[1].page, "Хаах").click();
    await reload("Би");
    await see("186 см");
    if ((await open()).height !== 186) throw new Error("Зөвшөөрсөн өндөр нийтлэгдсэнгүй");
    await tap("Нутаг засах");
    await wait(500);
    await shot("119-profile-place");
    await tap("Хаах");

    // ---- Утас: шинэ дугаарт очсон кодоор баталж байж л хүсэлт явна (mock код 1234) ----
    const loginStatus = async (phone) => (await fetch(`${API}/api/app/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone, password: demoPassword }) })).status;
    await tap("Утас засах");
    await wait(500);
    await type("Шинэ дугаар", (width) => `99112${width}`);
    await type("Одоогийн нууц үг", demoPassword);
    await shot("128-phone");
    await tap("Код авах");
    await see("дугаарт код илгээлээ");
    await type("Код", "9999", me);
    await press("Илгээх");
    await see("Код буруу", 12_000, me);
    await shot("129-phone-code");
    await type("Код", "1234", me);
    await press("Илгээх");
    await see("шинэ 9911 2", 12_000, me);
    await shot("130-phone-pending");
    await staff.goto(`${STAFF}/requests?tab=profiles`);
    await staff.locator(".list li", { hasText: name }).getByText("Дугаар баталгаажсан", { exact: true }).waitFor();
    await staff.screenshot({ path: path.join(__dirname, "..", "screenshots", "admin-phone.png") });
    await button(pages[1].page, "Хаах").click();
    await decide("profiles", true);
    await see("Таны дугаар солигдлоо", 35_000);
    await see("Та одоо энэ дугаараар нэвтэрнэ.", 3_000); // 30 секундын ээлжийг хүлээхгүй
    await shot("131-phone-changed");
    await tap("Ойлголоо");
    await reload("Би");
    await see("Та одоо энэ дугаараар нэвтэрнэ.");
    await shot("132-phone-done");
    const { width: mine } = pages.find((p) => p.page === me);
    const [newLogin, oldLogin] = [await loginStatus(`99112${mine}`), await loginStatus("88110000")];
    if (newLogin !== 200 || oldLogin === 200) throw new Error(`Шинэ дугаар ${newLogin}, хуучин ${oldLogin}`);

    // ---- Миний амжилт, цол ----
    await tap("Миний амжилт, цол");
    await see("Миний цол");
    await wait(600);
    await shot("120-record", { rest: true });
    await compare("120-record", "WrRecord");
    await tap(/^Чансаа/);
    await see("Улсын");
    await wait(900);
    await shot("121-record-ranking");
    await tap("Буцах");

    // ---- Цол мэдүүлэх, зурагтай ----
    await tap("Шинэ цол мэдүүлэх");
    await see("Аль наадам");
    await wait(400);
    await shot("122-title");
    await compare("122-title", "WrTitle");
    const file = path.join(__dirname, "..", "..", "admin", "public", "steppe.jpg");
    const attach = async () => {
      const chooser = me.waitForEvent("filechooser");
      await button(me, /Үнэмлэх эсвэл гэрчилгээ/).click();
      await (await chooser).setFiles(file);
      await see("Зураг хавсаргасан", 12_000, me);
      await photoShown(/Үнэмлэх эсвэл гэрчилгээ/, me);
    };
    const fill = async () => {
      await press(/Цолоо сонгоно уу/);
      await press("Улсын начин");
      await type("Аль наадам", "Улсын наадам 2026", me);
      await attach();
    };
    await fill();
    // Интернэт тасарсан: бичсэн нь, зураг нь үлдэнэ
    await me.context().setOffline(true);
    await press("Холбоонд илгээх");
    await wait(1500);
    await see("Зураг хавсаргасан", 12_000, me);
    await shot("123-title-offline", { rest: true });
    await me.context().setOffline(false);
    await press("Холбоонд илгээх");
    await see("Илгээлээ", 20_000, me);
    await shot("124-title-sent");
    await press("Ойлголоо");
    await see("Хянагдаж байна", 12_000, me);
    await button(pages[1].page, "Буцах").click();
    await wait(900);
    await shot("125-record-pending", { rest: true });
    // Ажилтан гэрчилгээг нь харж чадна
    await staff.goto(`${STAFF}/requests?tab=titles`);
    await staff.locator(".list li", { hasText: name }).getByRole("button", { name: "Гэрчилгээ" }).click();
    const image = staff.getByRole("img", { name: "Гэрчилгээний зураг" });
    await image.waitFor();
    await staff.waitForFunction((i) => i.naturalWidth > 0, await image.elementHandle());
    await decide("titles", false, "Гэрчилгээний зураг бүдэг байна");
    await see("Гэрчилгээний зураг бүдэг байна", 12_000);
    if ((await open()).title.name === "Улсын начин") throw new Error("Татгалзсан цол нийтлэгдсэн");
    await shot("126-record-rejected", { rest: true });
    await press("Шинэ цол мэдүүлэх");
    await wait(700);
    await fill();
    await press("Холбоонд илгээх");
    await see("Илгээлээ", 20_000, me);
    await press("Ойлголоо");
    await decide("titles", true);
    await each(({ page }) => page.waitForFunction(() => !/Татгалзсан|Хянагдаж/.test(document.querySelector("flt-semantics-host").innerText), null, { timeout: 35_000 }));
    await see("Улсын начин");
    if ((await open()).title.name !== "Улсын начин") throw new Error("Зөвшөөрсөн цол нийтлэгдсэнгүй");
    await shot("127-record-approved", { rest: true });
  }, { staff: true }],

  altan: [19, altan], // зохиомол багуудаар: altan.cjs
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
