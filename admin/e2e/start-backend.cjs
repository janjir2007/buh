// Starts the real backend for E2E tests on its own database, port and upload folders.
// Never touches buh: only databases named buh_test_e2e*.
const crypto = require("crypto");
const fs = require("fs");
const os = require("os");
const path = require("path");

const SLOT = Number(process.env.E2E_SLOT || 0);
const DB = SLOT ? `buh_test_e2e_${SLOT}` : "buh_test_e2e";
const need = (name) => {
  const v = process.env[name];
  if (!v) throw new Error(`${name} is not set (playwright.config.ts sets it)`);
  return v;
};
const files = path.join(os.tmpdir(), DB);
Object.assign(process.env, {
  DB_NAME: DB,
  PORT: String(4401 + SLOT),
  CORS_ORIGIN: [`http://localhost:${3461 + SLOT}`, process.env.E2E_EXTRA_ORIGIN].filter(Boolean).join(","),
  TRUST_PROXY: "0",
  NODE_ENV: "test",
  UPLOAD_DIR: path.join(files, "uploads"),
  PRIVATE_DIR: path.join(files, "private"),
  JWT_SECRET: crypto.randomBytes(32).toString("hex"),
  ADMIN_USERNAME: "e2e-owner",
  ADMIN_PASSWORD: need("E2E_OWNER_PASSWORD"),
  DEMO_PASSWORD: process.env.E2E_DEMO_PASSWORD || crypto.randomBytes(18).toString("base64url"),
});

const backend = path.join(__dirname, "..", "..", "backend", "src");
const createDatabase = require(path.join(backend, "createDb"));
const db = require(path.join(backend, "models"));
const migrate = require(path.join(backend, "migrate"));
const seed = require(path.join(backend, "seed"));

let phone = 99000000;
async function user(name) {
  const u = db.User.build({ name, phone: String(phone++) });
  await u.setPassword(process.env.DEMO_PASSWORD);
  return u.save();
}

async function requests(extra) {
  fs.mkdirSync(process.env.PRIVATE_DIR, { recursive: true });
  fs.copyFileSync(path.join(__dirname, "..", "public", "steppe.jpg"), path.join(process.env.PRIVATE_DIR, "e2e.jpg"));
  const photo = "e2e.jpg";
  const role = async (name, aimag, titleLevel) => db.RoleRequest.create({ name, aimag, titleLevel, photo, userId: (await user(name)).id });
  const title = await db.Title.findOne({ where: { name: "Улсын харцага" } });
  const wrestler = (name) => db.Wrestler.findOne({ where: { name } });

  // As in the design
  await role("Г.Даваадорж", "Төв", "sum");
  await role("Б.Золбоо", "Орхон", null);
  await db.TitleRequest.create({ wrestlerId: (await wrestler("Ц.Батсүлд")).id, titleId: title.id, year: 2026, naadam: "Улсын наадам", photo });
  await db.ProfileChange.create({ wrestlerId: (await wrestler("Ж.Хасбаатар")).id, field: "weight", oldValue: "118", newValue: "121" });

  // One set per viewport, so each run decides its own
  for (const tag of extra) {
    await role(`Ү.Шинэ ${tag}`, "Дундговь", null);
    await role(`Ү.Холбох ${tag}`, "Дундговь", "sum");
    await role(`Ү.Буруу ${tag}`, "Дундговь", null);
    await db.Wrestler.create({ name: `Ү.Холбох ${tag}`, aimag: "Дундговь" });
    const w = await db.Wrestler.create({ name: `Ү.Цолтой ${tag}`, aimag: "Увс", weight: 100 });
    await db.TitleRequest.create({ wrestlerId: w.id, titleId: title.id, year: 2026, naadam: "Улсын наадам", photo });
    await db.ProfileChange.create({ wrestlerId: w.id, field: "weight", oldValue: "100", newValue: "107" });
    // Phone change: one proved with the SMS code, one from before the code was needed
    for (const proved of [true, false]) {
      const u = await user(`Утас ${tag}`);
      const p = await db.Wrestler.create({ name: `${proved ? "Ү.Кодтой" : "Ү.Кодгүй"} ${tag}`, aimag: "Увс", userId: u.id });
      await db.ProfileChange.create({ wrestlerId: p.id, field: "phone", oldValue: u.phone, newValue: String(phone++), verifiedUserId: proved ? u.id : null });
    }
  }
}

(async () => {
  if (db.sequelize.config.database !== DB) throw new Error(`E2E backend only runs on ${DB}`);
  fs.rmSync(files, { recursive: true, force: true });
  await createDatabase(DB);
  await migrate({ force: true });
  await seed();
  const staff = db.Admin.build({ username: "e2e-staff", name: "Тест Ажилтан", role: "staff" });
  await staff.setPassword(need("E2E_STAFF_PASSWORD"));
  await staff.save();
  await requests(process.env.E2E_SHOTS ? [] : ["desktop", "tablet"]);
  require(path.join(backend, "index.js"));
})().catch((err) => {
  console.error("E2E backend failed to start:", err.message);
  process.exit(1);
});
