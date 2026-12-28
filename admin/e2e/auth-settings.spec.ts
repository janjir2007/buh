import { expect, test } from "@playwright/test";
import { dialog, expectNoSideScroll, loginAs, makeTournament, OWNER, STAFF, uid } from "./helpers";

test("login: wrong password, then the page that was asked for, then logout", async ({ page }) => {
  await page.goto("/requests");
  await expect(page).toHaveURL(/\/login\?next=%2Frequests/);
  await page.getByLabel("Нэвтрэх нэр").fill(OWNER.username);
  await page.getByLabel("Нууц үг").fill("wrong-password");
  await page.getByRole("button", { name: "Нэвтрэх" }).click();
  await expect(page.locator(".form-error")).toBeVisible();
  await page.getByLabel("Нууц үг").fill(OWNER.password());
  await page.getByRole("button", { name: "Нэвтрэх" }).click();
  await expect(page.getByRole("heading", { name: "Хүсэлтүүд" })).toBeVisible();
  await page.getByRole("button", { name: "Гарах" }).click();
  await expect(page).toHaveURL(/\/login/);
});

test("staff cannot open settings", async ({ page }) => {
  await loginAs(page, "/settings", STAFF);
  await expect(page.getByText("Энэ хуудсыг зөвхөн эзэмшигч үзнэ")).toBeVisible();
  await expect(page.getByRole("link", { name: "Тохиргоо" })).toHaveCount(0);
});

test("owner adds a staff member and edits a point rule", async ({ page }) => {
  await loginAs(page, "/settings");
  const username = `staff-${uid()}`;
  await page.getByRole("button", { name: "Ажилтан нэмэх" }).click();
  await dialog(page).getByLabel("Нэр", { exact: true }).fill("Шинэ Ажилтан");
  await dialog(page).getByLabel("Нэвтрэх нэр").fill(username);
  await dialog(page).getByLabel("Нууц үг").fill(`${uid()}-${uid()}`);
  await dialog(page).getByRole("button", { name: "Хадгалах" }).click();
  await expect(page.locator(".list li", { hasText: username })).toBeVisible();

  await page.getByRole("button", { name: "Онооны дүрэм" }).click();
  await page.getByRole("button", { name: "Дүрэм нэмэх" }).click();
  const name = `Дүрэм ${uid()}`;
  await dialog(page).getByLabel("Нэр", { exact: true }).fill(name);
  await dialog(page).getByLabel("Оролцооны нэмэгдэл").fill("10");
  await dialog(page).getByLabel("1-р даваа", { exact: true }).fill("5");
  await dialog(page).getByLabel("2-р даваа", { exact: true }).fill("20");
  await dialog(page).getByRole("button", { name: "Хадгалах" }).click();
  await expect(page.locator(".list li", { hasText: name })).toContainText("1-р даваа 15, 2-р даваа 30");
});

test("no page scrolls sideways, and buttons are at least 48 high", async ({ page }) => {
  const t = await makeTournament(8, { live: true });
  await loginAs(page, "/results");
  for (const url of [`/results?t=${t.id}`, "/requests", "/requests?tab=roles", "/tournaments", `/tournaments/${t.id}`, "/tournaments/new", "/wrestlers", "/wrestlers/2", "/settings", "/settings?tab=points"]) {
    await page.goto(url);
    await expect(page.locator(".main h1")).toBeVisible();
    await expect(page.locator(".spinner")).toHaveCount(0);
    await expectNoSideScroll(page);
    const small = await page.locator("button:visible, a.btn:visible, .nav a:visible").evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().height < 47.5).map((e) => e.textContent));
    expect(small, url).toEqual([]);
  }
});
