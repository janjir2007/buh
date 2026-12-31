// screenshots.cjs-ийн суурь: туршилтын backend (өөрийн сантай), вэб сервер, хоёр хэмжээний browser, дизайнтай зэрэгцүүлэх.
const crypto = require("crypto");
const fs = require("fs");
const http = require("http");
const path = require("path");
const { execFileSync, spawn } = require("child_process");

const ADMIN = path.join(__dirname, "..", "..", "admin");
const BACKEND = path.join(__dirname, "..", "..", "backend");
const ROOT = path.join(__dirname, "..", "build", "web");
const OUT = path.join(__dirname, "..", "screenshots");
const REF = path.join(__dirname, "..", "..", "reference", "v2", "screens"); // git-д ороогүй: байхгүй бол зэрэгцүүлэхгүй
const BUILT_API = "http://localhost:4411"; // flutter build web-ийн API_URL
const SIZES = [[390, 844], [360, 640]];
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".svg": "image/svg+xml", ".ttf": "font/ttf" };
const { chromium } = require(require.resolve("@playwright/test", { paths: [ADMIN] }));

// Зурагт хэдэн өөр өнгө байна: хоосон дэвсгэр 1, камерын дүрс ~60, гэрэл зураг 300-аас олон
const colors = (page, png) => page.evaluate(async (src) => {
  const image = new Image();
  image.src = src;
  await image.decode();
  const canvas = new OffscreenCanvas(image.width, image.height).getContext("2d");
  canvas.drawImage(image, 0, 0);
  const { data } = canvas.getImageData(0, 0, image.width, image.height);
  const seen = new Set();
  for (let i = 0; i < data.length; i += 4) seen.add(((data[i] >> 3) << 10) | ((data[i + 1] >> 3) << 5) | (data[i + 2] >> 3));
  return seen.size;
}, `data:image/png;base64,${png.toString("base64")}`);

// Хэсэг бүр өөрийн slot-той: өөр сан, өөр порт, тиймээс зэрэг ажиллаж болно
// staff: жинхэнэ админ вэбийг (Next build) энэ slot-ын backend-тэй хамт асаана, ctx.staff нь нэвтэрсэн ажилтны хуудас
async function run(slot, scenario, { staff = false } = {}) {
  const API = `http://localhost:${4401 + slot}`;
  const WEB = `http://localhost:${3461 + slot}`;
  const STAFF = `http://localhost:${3661 + slot}`;
  const DB = `buh_test_e2e_${slot}`;
  const password = crypto.randomBytes(18).toString("base64url");
  if (!fs.existsSync(path.join(ROOT, "index.html"))) throw new Error("build/web алга. Эхлээд flutter build web (screenshots.cjs-ийн эхэнд).");
  fs.mkdirSync(OUT, { recursive: true });

  const script = fs.readFileSync(path.join(ROOT, "main.dart.js"), "utf8").replaceAll(BUILT_API, API);
  if (!script.includes(API)) throw new Error(`build/web ${BUILT_API} хаягтай биш байна`);
  const server = http.createServer((req, res) => {
    let file = path.normalize(path.join(ROOT, decodeURIComponent(new URL(req.url, WEB).pathname)));
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(ROOT, "index.html");
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
    if (path.basename(file) === "main.dart.js") res.end(script);
    else fs.createReadStream(file).pipe(res);
  });
  await new Promise((resolve) => server.listen(3461 + slot, resolve));
  const demoPassword = crypto.randomBytes(18).toString("base64url");
  const backend = spawn(process.execPath, [path.join(ADMIN, "e2e", "start-backend.cjs")], {
    env: { ...process.env, E2E_SLOT: String(slot), E2E_SHOTS: "1", ...(staff && { E2E_EXTRA_ORIGIN: STAFF }), E2E_OWNER_PASSWORD: password, E2E_STAFF_PASSWORD: password, E2E_DEMO_PASSWORD: demoPassword }, stdio: ["ignore", "ignore", "inherit"],
  });
  const next = [path.join(ADMIN, "node_modules", "next", "dist", "bin", "next")];
  const nextOptions = { cwd: ADMIN, stdio: ["ignore", "ignore", "inherit"], env: { ...process.env, NEXT_DIST_DIR: `.next-e2e-${slot}`, NEXT_PUBLIC_API_URL: API, NEXT_PUBLIC_DEMO: "true" } };
  let site;
  const browser = await chromium.launch();
  try {
    if (staff) {
      // Next өөрийн хавтсыг tsconfig, next-env рүү бичдэг: буцааж тавина
      const kept = ["tsconfig.json", "next-env.d.ts"].map((f) => path.join(ADMIN, f)).filter((f) => fs.existsSync(f)).map((f) => [f, fs.readFileSync(f)]);
      const code = await new Promise((resolve) => spawn(process.execPath, [...next, "build"], nextOptions).on("exit", resolve));
      for (const [f, data] of kept) fs.writeFileSync(f, data);
      if (code) throw new Error("Админ build амжилтгүй");
      site = spawn(process.execPath, [...next, "start", "-p", String(3661 + slot)], nextOptions);
    }
    for (let i = 0; !(await fetch(`${API}/api/health`).then((r) => r.ok, () => false)); i++) {
      if (i > 120) throw new Error("Backend асахгүй байна");
      await new Promise((r) => setTimeout(r, 250));
    }
    let token;
    const call = async (method, url, body) => {
      const res = await fetch(API + url, { method, headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(body && { "Content-Type": "application/json" }) }, body: body && JSON.stringify(body) });
      const data = await res.json();
      if (!res.ok) throw new Error(`${method} ${url}: ${JSON.stringify(data)}`);
      return data;
    };
    token = (await call("POST", "/api/admin/login", { username: "e2e-owner", password })).token;
    const admin = (method, url, body) => call(method, `/api/admin${url}`, body);
    const home = () => call("GET", "/api/app/home");
    const outside = new Set();
    const errors = [];
    const pages = await Promise.all(SIZES.map(async ([width, height]) => {
      // Утасны цагийн бүс буруу байсан ч зөв харагдах ёстой
      // Хөдөлгөөнгүй: зураг бүр эцсийн байдлаараа, давтахад ижил
      const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2, reducedMotion: "reduce", locale: "mn-MN", timezoneId: "America/New_York" });
      const page = await context.newPage();
      page.setDefaultTimeout(15_000);
      page.on("request", (r) => /^(http:\/\/localhost|data:|blob:)/.test(r.url()) || outside.add(r.url()));
      page.on("console", (m) => /EXCEPTION|overflowed/.test(m.text()) && errors.push(`${width}: ${m.text().slice(0, 600)}`));
      page.on("pageerror", (e) => errors.push(`${width}: ${e.message}`));
      return { page, context, width, height };
    }));
    const each = (fn) => Promise.all(pages.map(fn));
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const button = (page, name, exact = true) => page.getByRole("button", { name, exact }).first();
    let staffPage;
    if (staff) {
      staffPage = await (await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: "mn-MN", timezoneId: "America/New_York" })).newPage();
      staffPage.setDefaultTimeout(15_000);
      await staffPage.addInitScript((t) => localStorage.setItem("buh-admin-token", t), token);
      for (let i = 0; !(await fetch(`${STAFF}/login`).then((r) => r.ok, () => false)); i++) {
        if (i > 120) throw new Error("Админ вэб асахгүй байна");
        await wait(250);
      }
    }
    const ctx = {
      pages, staff: staffPage, STAFF,
      // Дэлгэцэнд энэ бичвэр гартал хүлээнэ. page: зөвхөн нэг хэмжээ дээр
      see: (text, ms = 12_000, only = null) => each(({ page, width }) => (only && only !== page ? null : page.waitForFunction((t) => {
        const root = document.querySelector("flt-semantics-host");
        return [root?.innerText, ...[...root?.querySelectorAll("[aria-label]") ?? []].map((e) => e.getAttribute("aria-label"))].join(" ").includes(t);
      }, text, { timeout: ms })
        .catch(async () => { throw new Error(`${width}: "${text}" гарсангүй: ${(await page.locator("flt-semantics-host").innerText()).slice(0, 400)}`); }))),
      // Хавсаргасан зураг товч дотроо (зүүн талын 56x56) үнэхээр зурагдтал. Хугацаандаа гарахгүй бол апп-ын алдаа: зургийг авахгүй, унана.
      photoShown: (name, only = null) => each(async ({ page, width }) => {
        if (only && only !== page) return;
        const until = Date.now() + 15_000;
        for (;;) {
          const box = await button(page, name).boundingBox();
          const clip = { x: box.x + 22, y: box.y + box.height / 2 - 24, width: 48, height: 48 };
          if ((await colors(page, await page.screenshot({ clip }))) > 150) return;
          if (Date.now() > until) throw new Error(`${width}: хавсаргасан зураг харагдахгүй байна: ${name}`);
          await wait(250);
        }
      }),
      API, admin, home, each, wait, button, demoPassword,
      open: () => each(async ({ page }) => {
        await page.goto(WEB);
        await page.locator("flt-semantics-placeholder").waitFor({ state: "attached", timeout: 60_000 });
        await page.evaluate(() => document.querySelector("flt-semantics-placeholder").click());
        await button(page, /^(Барилдаан|Тэмцээн)$/).waitFor(); // үзэгчийн эсвэл бөхийн хэсэг
        await wait(1200);
      }),
      tap: (name, exact) => each(({ page }) => button(page, name, exact).click()),
      // Нүүрний Бөхчүүд, Чансаа товч: намхан дэлгэцэнд доод цэсний доор байвал гүйлгэнэ
      link: (name) => each(async ({ page, width, height }) => {
        const link = button(page, name);
        for (let i = 0; i < 12; i++) {
          const box = await link.boundingBox({ timeout: 1000 }).catch(() => null);
          if (box && box.y > 40 && box.y + box.height < height - 115) break;
          await page.mouse.move(width / 2, height / 2);
          await page.mouse.wheel(0, 80);
          await wait(250);
        }
        await link.click();
      }),
      // Хуудасны эхэнд
      top: () => each(async ({ page, width, height }) => {
        await page.mouse.move(width / 2, height / 2);
        await page.mouse.wheel(0, -20000);
        await wait(500);
      }),
      // rest: доош нь гүйлгэсэн зургийг бас авна
      shot: (name, { rest = false } = {}) => each(async ({ page, width, height }) => {
        await page.mouse.move(2, 60); // hover өнгө орохгүй
        const save = (suffix) => page.screenshot({ path: path.join(OUT, `${width}x${height}-${name}${suffix}.png`) });
        await wait(450);
        await save("");
        if (!rest) return;
        const wheel = async (dy) => {
          await page.mouse.move(width / 2, height / 2);
          await page.mouse.wheel(0, dy);
          await page.mouse.move(2, 60);
          await wait(450);
        };
        await wheel(6000);
        await save("-end");
        await wheel(-20000);
      }),
      // Хуудасны доод хэсэг рүү
      bottom: () => each(async ({ page, width, height }) => {
        await page.mouse.move(width / 2, height / 2);
        await page.mouse.wheel(0, 6000);
        await wait(500);
      }),
      // text: бичих зүйл, эсвэл хэмжээ бүрд өөрийг буцаах функц
      type: (label, text, only = null) => each(async ({ page, width }) => {
        if (only && only !== page) return;
        const box = page.getByRole("textbox", { name: label }).filter({ visible: true }).first(); // autofill нь далд талбар нэмдэг
        await box.click();
        await wait(200);
        await page.keyboard.press("Control+a");
        await page.keyboard.type(typeof text === "function" ? text(width) : text, { delay: 15 });
      }),
      // Demo хэрэглэгчээр апп дотроос нэвтэрнэ (нууц үг нь санамсаргүй, зөвхөн энэ ажиллуулалтад)
      login: async (phone) => {
        await ctx.open();
        await ctx.tap("Би");
        await wait(600);
        await ctx.type("Утасны дугаар", phone);
        await ctx.type("Нууц үг", demoPassword);
        await ctx.tap("Нэвтрэх");
        if (phone === "88110000") return each(({ page }) => button(page, "Тэмцээн").waitFor()); // бөх: шууд бөхийн хэсэг
        await each(({ page }) => button(page, "Бөх нэмэх").waitFor());
        await ctx.tap("Нүүр");
        await each(({ page }) => button(page, "Чансаа").waitFor());
      },
      offline: (on) => each(({ context }) => context.setOffline(on)),
      block: () => each(({ page }) => page.route(`${API}/**`, (r) => r.abort())),
      hang: () => each(({ page }) => page.route(`${API}/**`, () => {})),
      unblock: () => each(({ page }) => page.unroute(`${API}/**`)),
      reply: (url, body) => each(({ page }) => page.route(`${API}/api/app${url}`, (r) => r.fulfill({ json: body, headers: { "Access-Control-Allow-Origin": WEB } }))),
      // Backend-ийн models дээр шууд код ажиллуулна, зөвхөн энэ slot-ын туршилтын санд
      db: (code) => execFileSync(process.execPath, ["-e", `
        const db = require("./src/models");
        if (db.sequelize.config.database !== "${DB}") throw new Error("буруу сан");
        (async () => { ${code} })().then(() => db.sequelize.close());
      `], { cwd: BACKEND, env: { ...process.env, DB_NAME: DB, NODE_ENV: "test", JWT_SECRET: password } }),
      // Амьд тэмцээнийг дуустал нь: улаан үргэлж ялна
      playAll: async (id) => {
        for (;;) {
          const t = await admin("GET", `/tournaments/${id}?round=current`);
          if (t.finalDone) return;
          if (!t.roundConfirmed) await admin("POST", `/tournaments/${id}/confirm-round`, { round: t.currentRound, drawKey: t.drawKey });
          for (const m of t.rounds[0].matches) if (m.status !== "done") await admin("POST", `/matches/${m.id}/result`, { winnerId: m.red.id });
        }
      },
      // Дуусгаад огноог нь өчигдөр болгоно: тэмцээнгүй өдөр, түрүү бөх нь үлдэнэ
      quiet: async (id) => {
        await ctx.playAll(id);
        await admin("POST", `/tournaments/${id}/finish`);
        ctx.db(`const day = new Date(Date.now() - 24 * 3600e3);
          await db.Tournament.update({ date: day.toISOString().slice(0, 10), finishedAt: day }, { where: { id: ${Number(id)} } });`);
        if ((await home()).state !== "quiet") throw new Error("Тэмцээнгүй өдөр болсонгүй");
      },
      // Зүүн нь дизайн (reference/v2/screens/<design>.jpg), баруун нь апп
      compare: async (name, design) => {
        const ref = path.join(REF, `${design}.jpg`);
        if (!fs.existsSync(ref)) return;
        const context = await browser.newContext({ viewport: { width: 800, height: 844 } });
        const page = await context.newPage();
        const data = (f, type) => `data:image/${type};base64,${fs.readFileSync(f).toString("base64")}`;
        await page.setContent(`<body style="margin:0;display:flex;gap:20px;background:#777;align-items:flex-start">
          <img style="width:390px" src="${data(ref, "jpeg")}">
          <img style="width:390px;height:844px" src="${data(path.join(OUT, `390x844-${name}.png`), "png")}"></body>`);
        await wait(200);
        await page.screenshot({ path: path.join(OUT, `compare-${name}.png`) });
        await context.close();
      },
    };
    await scenario(ctx);
    if (outside.size) throw new Error(`Гадаад хаяг дуудсан: ${[...outside].join(", ")}`);
    if (errors.length) throw new Error(errors.join("\n"));
  } finally {
    await browser.close();
    server.close();
    backend.kill();
    site?.kill();
  }
}

module.exports = { run };
