// Нүүрний бүх төлвийг жинхэнэ backend, вэб build дээр зурна: app/screenshots/<хэмжээ>-<нэр>.png (git-д орохгүй).
// Эхлээд: flutter build web --debug --no-web-resources-cdn --dart-define=API_URL=http://localhost:4411
// Дараа нь: node tool/screenshots.cjs. Playwright, туршилтын backend-ийг ../admin-аас авна; өөрийн сантай (buh_test_e2e_10), buh-д хүрэхгүй.
const crypto = require("crypto");
const fs = require("fs");
const http = require("http");
const path = require("path");
const { execFileSync, spawn } = require("child_process");

const SLOT = 10;
const API = `http://localhost:${4401 + SLOT}`;
const WEB = `http://localhost:${3461 + SLOT}`;
const ADMIN = path.join(__dirname, "..", "..", "admin");
const ROOT = path.join(__dirname, "..", "build", "web");
const OUT = path.join(__dirname, "..", "screenshots");
const REF = path.join(__dirname, "..", "..", "reference", "screens");
const { chromium } = require(require.resolve("@playwright/test", { paths: [ADMIN] }));
const SIZES = [[390, 844], [360, 640]];
const password = crypto.randomBytes(18).toString("base64url");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".svg": "image/svg+xml", ".ttf": "font/ttf" };

let token;
async function call(method, url, body, auth = token) {
  const res = await fetch(API + url, { method, headers: { ...(auth && { Authorization: `Bearer ${auth}` }), ...(body && { "Content-Type": "application/json" }) }, body: body && JSON.stringify(body) });
  const data = await res.json();
  if (!res.ok) throw new Error(`${method} ${url}: ${JSON.stringify(data)}`);
  return data;
}
const admin = (method, url, body) => call(method, `/api/admin${url}`, body);
const home = () => call("GET", "/api/app/home");

function serve() {
  const server = http.createServer((req, res) => {
    let file = path.normalize(path.join(ROOT, decodeURIComponent(new URL(req.url, WEB).pathname)));
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(ROOT, "index.html");
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(3461 + SLOT, () => resolve(server)));
}

(async () => {
  if (!fs.existsSync(path.join(ROOT, "index.html"))) throw new Error("build/web алга. Эхлээд flutter build web (дээрх команд).");
  fs.mkdirSync(OUT, { recursive: true });
  const backend = spawn(process.execPath, [path.join(ADMIN, "e2e", "start-backend.cjs")], {
    env: { ...process.env, E2E_SLOT: String(SLOT), E2E_SHOTS: "1", E2E_OWNER_PASSWORD: password, E2E_STAFF_PASSWORD: password }, stdio: ["ignore", "ignore", "inherit"],
  });
  const server = await serve();
  const browser = await chromium.launch();
  try {
    for (let i = 0; !(await fetch(`${API}/api/health`).then((r) => r.ok, () => false)); i++) {
      if (i > 120) throw new Error("Backend асахгүй байна");
      await new Promise((r) => setTimeout(r, 250));
    }
    token = (await call("POST", "/api/admin/login", { username: "e2e-owner", password })).token;
    const outside = new Set();
    const errors = [];
    const pages = await Promise.all(SIZES.map(async ([width, height]) => {
      const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, locale: "mn-MN", timezoneId: "America/New_York" });
      const page = await context.newPage();
      page.on("request", (r) => /^(http:\/\/localhost|data:|blob:)/.test(r.url()) || outside.add(r.url()));
      page.on("console", (m) => /EXCEPTION|overflowed/.test(m.text()) && errors.push(`${width}: ${m.text().slice(0, 400)}`));
      page.on("pageerror", (e) => errors.push(`${width}: ${e.message}`));
      return { page, context, width, height };
    }));
    const each = (fn) => Promise.all(pages.map(fn));
    const open = () => each(async ({ page }) => {
      await page.goto(WEB);
      await page.locator("flt-semantics-placeholder").waitFor({ state: "attached", timeout: 60_000 });
      await page.evaluate(() => document.querySelector("flt-semantics-placeholder").click());
      await page.getByRole("button", { name: "Чансаа" }).first().waitFor();
      await page.waitForTimeout(1500);
    });
    const shot = (name, { rest = false } = {}) => each(async ({ page, width, height }) => {
      await page.mouse.move(2, 60); // hover өнгө орохгүй
      const save = (suffix) => page.screenshot({ path: path.join(OUT, `${width}x${height}-${name}${suffix}.png`) });
      await page.waitForTimeout(400);
      await save("");
      if (!rest) return;
      await page.mouse.move(width / 2, height / 2);
      await page.mouse.wheel(0, 5000);
      await page.mouse.move(2, 60);
      await page.waitForTimeout(500);
      await save("-end");
      await page.mouse.move(width / 2, height / 2);
      await page.mouse.wheel(0, -9000);
      await page.waitForTimeout(300);
    });
    const button = (page, name) => page.getByRole("button", { name }).first();

    await open();
    await shot("01-home-match-on", { rest: true });
    await each(({ page }) => button(page, "Бөхийн 3 энгийн дүрэм").click());
    await shot("02-home-rules");
    await each(({ page }) => page.keyboard.press("Escape"));

    let { live } = await home();
    await admin("POST", `/matches/${live.live[0].id}/result`, { winnerId: live.live[0].red.id });
    await open();
    await shot("03-home-next-match");

    ({ live } = await home());
    await admin("POST", `/matches/${live.next[0].id}/result`, { winnerId: live.next[0].red.id });
    await open();
    await shot("04-home-round-done");

    for (;;) {
      const t = await admin("GET", `/tournaments/${live.id}?round=current`);
      if (t.finalDone) break;
      if (!t.roundConfirmed) await admin("POST", `/tournaments/${live.id}/confirm-round`, { round: t.currentRound, drawKey: t.drawKey });
      for (const m of t.rounds[0].matches) if (m.status !== "done") await admin("POST", `/matches/${m.id}/result`, { winnerId: m.red.id });
    }
    await open();
    await shot("05-home-champion");

    // Интернэт тасарсан: хуучин мэдээлэл хэвээр, дээр нь жижиг мөр
    await each(({ context }) => context.setOffline(true));
    await each(({ page }) => page.waitForTimeout(500));
    await each(({ page }) => button(page, "Чансаа").click());
    await each(({ page }) => button(page, "Нүүр").click());
    await each(({ page }) => page.waitForTimeout(1200));
    await shot("06-home-offline-line");
    await each(({ context }) => context.setOffline(false));

    // Анх нээхэд сервергүй
    await each(({ page }) => page.route(`${API}/**`, (r) => r.abort()));
    await open();
    await shot("07-home-no-internet");
    await each(({ page }) => page.unroute(`${API}/**`));
    await each(({ page }) => page.route(`${API}/**`, () => {}));
    await open();
    await shot("08-home-loading");
    await each(({ page }) => page.unroute(`${API}/**`));

    // Тэмцээнгүй өдөр: дуусгаад, туршилтын санд огноог нь өчигдөр болгоно (түрүү бөх нь үлдэнэ)
    await admin("POST", `/tournaments/${live.id}/finish`);
    execFileSync(process.execPath, ["-e", `
      const { sequelize, Tournament } = require("./src/models");
      if (sequelize.config.database !== process.env.DB_NAME) throw new Error("буруу сан");
      const day = new Date(Date.now() - 24 * 3600e3);
      Tournament.update({ date: day.toISOString().slice(0, 10), finishedAt: day }, { where: { id: ${Number(live.id)} } }).then(() => sequelize.close());
    `], { cwd: path.join(__dirname, "..", "..", "backend"), env: { ...process.env, DB_NAME: `buh_test_e2e_${SLOT}`, NODE_ENV: "test", JWT_SECRET: password } });
    if ((await home()).state !== "quiet") throw new Error("Тэмцээнгүй өдөр болсонгүй");
    await open();
    await shot("10-home-quiet", { rest: true });
    await each(({ page }) => page.getByRole("switch", { name: "Надад сануулаарай" }).click());
    await each(({ page }) => page.waitForTimeout(700));
    await shot("11-login");
    await each(({ page }) => button(page, "Google-ээр нэвтрэх").click());
    await each(({ page }) => page.getByRole("switch", { name: "Сануулахаар тохирлоо" }).waitFor());
    await each(({ page }) => page.waitForTimeout(4500));
    await shot("12-home-reminder-on");

    // Дизайнтай зэрэгцүүлэх: зүүн нь дизайн, баруун нь апп
    const { page } = await browser.newContext({ viewport: { width: 800, height: 844 } }).then(async (c) => ({ page: await c.newPage() }));
    const data = (f, type) => `data:image/${type};base64,${fs.readFileSync(f).toString("base64")}`;
    for (const [name, file, column] of [
      ["01-home-match-on", "fan-1-home-live-results-wrestlers", 0], ["10-home-quiet", "fan-3-rules-bio-quiethome-mypage", 2], ["11-login", "fan-2-profile-winner-ranking-login", 3],
    ]) {
      await page.setContent(`<body style="margin:0;display:flex;gap:20px;background:#777">
        <div style="width:390px;height:844px;background:url(${data(path.join(REF, `${file}.png`), "webp")}) -${12 + column * 402}px -24px"></div>
        <img style="width:390px;height:844px" src="${data(path.join(OUT, `390x844-${name}.png`), "png")}"></body>`);
      await page.waitForTimeout(200);
      await page.screenshot({ path: path.join(OUT, `compare-${name}.png`) });
    }
    if (outside.size) throw new Error(`Гадаад хаяг дуудсан: ${[...outside].join(", ")}`);
    if (errors.length) throw new Error(errors.join("\n"));
    console.log(`Бэлэн: ${fs.readdirSync(OUT).length} зураг, гадаад хүсэлт 0`);
  } finally {
    await browser.close();
    server.close();
    backend.kill();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
