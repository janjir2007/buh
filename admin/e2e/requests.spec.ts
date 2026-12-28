import { expect, test } from "@playwright/test";
import { call, dialog, loginAs, makeTournament, STAFF } from "./helpers";

const count = async (page: import("@playwright/test").Page) => Number(await page.locator(".nav-count").innerText());

test("tournament request: approve, and the badge goes down", async ({ page }) => {
  await loginAs(page, "/requests", STAFF);
  const rows = page.locator(".list li");
  await expect(rows.first()).toBeVisible();
  const before = await count(page);
  const name = await rows.first().locator("strong").innerText();
  await rows.first().getByRole("button", { name: "Зөвшөөрөх" }).click();
  await expect(rows.filter({ hasText: name })).toHaveCount(0);
  await expect(page.locator(".nav-count")).toHaveText(String(before - 1));
});

test("wrestler role: private photo, link an existing one, create a new one, reject with a reason", async ({ page }, info) => {
  const tag = info.project.name;
  await loginAs(page, "/requests?tab=roles", STAFF);
  const row = (name: string) => page.locator(".list li", { hasText: `${name} ${tag}` });

  await row("Ү.Холбох").getByRole("button", { name: "Үнэмлэх" }).click();
  const photo = dialog(page).getByRole("img", { name: "Үнэмлэхийн зураг" });
  await expect(photo).toHaveAttribute("src", /^blob:/);
  await expect.poll(() => photo.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  await dialog(page).getByRole("button", { name: "Хаах" }).last().click();

  await row("Ү.Холбох").getByRole("button", { name: "Зөвшөөрөх" }).click();
  // ^: "Шинэ бөх үүсгэх" also shows this name, and is there before the list has loaded
  await dialog(page).getByRole("radio", { name: new RegExp(`^Ү.Холбох ${tag}`) }).check();
  await dialog(page).getByRole("button", { name: "Зөвшөөрөх" }).click();
  await expect(row("Ү.Холбох")).toHaveCount(0);
  const linked = await call<{ items: { linked: boolean }[] }>("GET", `/wrestlers?q=${encodeURIComponent(`Ү.Холбох ${tag}`)}`);
  expect(linked.items.map((w) => w.linked)).toEqual([true]);

  await row("Ү.Шинэ").getByRole("button", { name: "Зөвшөөрөх" }).click();
  await dialog(page).getByRole("radio", { name: /Шинэ бөх үүсгэх/ }).check();
  await dialog(page).getByLabel("Цол").selectOption({ label: "Сумын заан" });
  await dialog(page).getByRole("button", { name: "Зөвшөөрөх" }).click();
  await expect(row("Ү.Шинэ")).toHaveCount(0);

  await row("Ү.Буруу").getByRole("button", { name: "Татгалзах" }).click();
  await dialog(page).getByLabel(/Шалтгаан/).fill("Зураг бүдэг");
  await dialog(page).getByRole("button", { name: "Татгалзах" }).click();
  await expect(row("Ү.Буруу")).toHaveCount(0);
});

test("title and profile change: approve shows old → new and changes the wrestler", async ({ page }, info) => {
  const name = `Ү.Цолтой ${info.project.name}`;
  await loginAs(page, "/requests?tab=titles");
  const row = page.locator(".list li", { hasText: name });
  await expect(row).toContainText("Улсын харцага болсон, 2026");
  await row.getByRole("button", { name: "Зөвшөөрөх" }).click();
  await expect(row).toHaveCount(0);
  await page.getByRole("button", { name: /Мэдээлэл засах/ }).click();
  await expect(row).toContainText("Жин: 100 кг → 107 кг");
  await row.getByRole("button", { name: "Зөвшөөрөх" }).click();
  await expect(row).toHaveCount(0);
  const { items } = await call<{ items: { weight: number; title: { name: string } }[] }>("GET", `/wrestlers?q=${encodeURIComponent(name)}`);
  expect([items[0].weight, items[0].title.name]).toEqual([107, "Улсын харцага"]);
});

test("phone change: only a number proved with a code can be approved, the old request says why", async ({ page }, info) => {
  await loginAs(page, "/requests?tab=profiles", STAFF);
  const row = (name: string) => page.locator(".list li", { hasText: `${name} ${info.project.name}` });

  await expect(row("Ү.Кодтой").getByText("Дугаар баталгаажсан", { exact: true })).toBeVisible();
  await row("Ү.Кодтой").getByRole("button", { name: "Зөвшөөрөх" }).click();
  await expect(row("Ү.Кодтой")).toHaveCount(0);

  await expect(row("Ү.Кодгүй").getByText("Дугаар баталгаажаагүй", { exact: true })).toBeVisible();
  await expect(row("Ү.Кодгүй")).toContainText("зөвшөөрөх боломжгүй");
  await expect(row("Ү.Кодгүй").getByRole("button", { name: "Зөвшөөрөх" })).toBeDisabled();
  await row("Ү.Кодгүй").getByRole("button", { name: "Татгалзах" }).click();
  await dialog(page).getByLabel(/Шалтгаан/).fill("Дугаараа кодоор баталгаажуулж дахин илгээнэ үү");
  await dialog(page).getByRole("button", { name: "Татгалзах" }).click();
  await expect(row("Ү.Кодгүй")).toHaveCount(0);
});

test("many open tournaments: capacity follows the chosen one", async ({ page }) => {
  const t = await makeTournament(3, { close: false });
  await loginAs(page, "/requests");
  await page.getByLabel("Тэмцээн", { exact: true }).selectOption({ label: t.name });
  await expect(page.locator(".capacity")).toContainText("3 / 64 бөх");
  await expect(page.getByText("Хүлээгдэж буй хүсэлт алга")).toBeVisible();
});
