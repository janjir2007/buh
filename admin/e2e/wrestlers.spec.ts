import { expect, test } from "@playwright/test";
import path from "node:path";
import { call, dialog, loginAs, makeWrestlers, STAFF, uid } from "./helpers";

test("create, edit, photo", async ({ page }) => {
  const name = `Н.Шинэ ${uid()}`;
  await loginAs(page, "/wrestlers/new", STAFF);
  await page.getByLabel("Нэр", { exact: true }).fill(name);
  await page.getByLabel("Аймаг").fill("Завхан");
  await page.getByRole("button", { name: "Хадгалах" }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
  await page.getByLabel("Жин (кг)").fill("5");
  await page.getByRole("button", { name: "Хадгалах" }).click();
  await expect(page.locator(".form-error")).toContainText("Жин");
  await page.getByLabel("Жин (кг)").fill("120");
  await page.getByRole("button", { name: "Хадгалах" }).click();
  await expect(page.locator(".form-error")).toHaveCount(0);
  await page.getByLabel("Энгийн зураг оруулах").setInputFiles(path.join(__dirname, "..", "public", "steppe.jpg"));
  const img = page.getByRole("img", { name: /энгийн зураг/ });
  await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  await page.goto(`/wrestlers?q=${encodeURIComponent(name)}`);
  await expect(page.locator(".list li")).toHaveCount(1);
});

test("title history: add, delete, then staff must choose the current title", async ({ page }) => {
  const [w] = await makeWrestlers(1, "Цол");
  await loginAs(page, `/wrestlers/${w.id}`, STAFF);
  const history = page.locator(".box", { hasText: "Цолны түүх" });
  for (const [title, year] of [["Аймгийн заан", "2020"], ["Улсын начин", "2024"]]) {
    await history.getByRole("button", { name: "Цол нэмэх" }).click();
    await dialog(page).getByLabel("Цол", { exact: true }).selectOption({ label: title });
    await dialog(page).getByLabel("Авсан он").fill(year);
    await dialog(page).getByRole("button", { name: "Нэмэх" }).click();
    await expect(history.locator("li", { hasText: title })).toContainText(year);
  }
  await expect(page.locator(".top")).toContainText("Улсын начин");

  await history.getByRole("button", { name: "Улсын начин, 2024: устгах" }).click();
  await expect(dialog(page)).toContainText(w.name);
  await dialog(page).getByRole("button", { name: "Устгах" }).click();
  await expect(dialog(page)).toContainText("Одоогийн цолыг шалгана уу");
  await expect(dialog(page)).toContainText("Үлдсэн: Аймгийн заан (2020)");
  // It cannot be skipped
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toContainText("Одоогийн цолыг шалгана уу");
  await dialog(page).getByRole("button", { name: "Энэ цол зөв" }).click();
  await expect(dialog(page)).toContainText("Одоогийн цолыг сонгоно уу");
  await dialog(page).getByLabel("Одоогийн цол").selectOption({ label: "Аймгийн заан" });
  await dialog(page).getByRole("button", { name: "Энэ цол зөв" }).click();
  await expect(dialog(page)).toHaveCount(0);
  await expect(page.locator(".top")).toContainText("Аймгийн заан");
  expect((await call<{ title: { name: string } }>("GET", `/wrestlers/${w.id}`)).title.name).toBe("Аймгийн заан");
});

test("unlinking the app user: only the owner sees it", async ({ page, browser }, info) => {
  // Ж.Хасбаатар is linked in the demo data; the second viewport finds it already unlinked
  const { items } = await call<{ items: { id: number; name: string; linked: boolean }[] }>("GET", `/wrestlers?q=${encodeURIComponent(info.project.name === "desktop" ? "Ж.Хасбаатар" : "Ү.Холбох tablet")}`);
  const w = items[0];
  expect(w.linked).toBe(true);
  const other = await browser.newPage({ baseURL: info.project.use.baseURL });
  await loginAs(other, `/wrestlers/${w.id}`, STAFF);
  await expect(other.getByText("Холбогдсон", { exact: true })).toBeVisible();
  await expect(other.getByRole("button", { name: "Хэрэглэгчийг салгах" })).toHaveCount(0);
  await other.close();

  await loginAs(page, `/wrestlers/${w.id}`);
  await page.getByRole("button", { name: "Хэрэглэгчийг салгах" }).click();
  await expect(dialog(page)).toContainText(w.name);
  await dialog(page).getByRole("button", { name: "Салгах" }).click();
  await expect(page.getByText("Холбоогүй", { exact: true })).toBeVisible();
});
