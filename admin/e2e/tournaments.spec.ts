import { expect, test } from "@playwright/test";
import { call, day, dialog, get, loginAs, makeTournament, makeWrestlers, uid } from "./helpers";

test("create, publish, edit, close and cancel a tournament", async ({ page }) => {
  await loginAs(page, "/tournaments/new");
  const name = `Шинэ цом ${uid()}`;
  await page.getByLabel("Тэмцээний нэр").fill(name);
  await page.getByLabel("Болох өдөр").fill("2027-03-13");
  await page.getByLabel("Байршил").fill("Бөхийн өргөө");
  await page.getByRole("button", { name: "256", exact: true }).click();
  const preview = page.locator(".preview");
  await expect(preview).toContainText(name);
  await expect(preview).toContainText("2027 оны 3-р сарын 13");
  await expect(preview).toContainText("256 бөх");
  await expect(preview).toContainText("8 даваа");
  await page.getByRole("button", { name: "Ноорог хадгалах" }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
  await expect(page.locator(".top .pill")).toHaveText("Ноорог");

  await page.getByRole("link", { name: "Засах" }).click();
  await page.getByLabel("Байршил").fill("Төв цэнгэлдэх");
  await page.getByRole("button", { name: "Хадгалах" }).click();
  await expect(page.locator(".top")).toContainText("Төв цэнгэлдэх");

  await page.getByRole("button", { name: "Нийтлэх" }).click();
  await dialog(page).getByRole("button", { name: "Нийтлэх" }).click();
  await expect(page.locator(".top .pill")).toHaveText("Бүртгэл");
  await page.getByRole("button", { name: "Бүртгэл хаах" }).click();
  await dialog(page).getByRole("button", { name: "Бүртгэл хаах" }).click();
  await expect(page.locator(".top .pill")).toHaveText("Бүртгэл хаагдсан");
  await page.getByRole("button", { name: "Цуцлах" }).click();
  await dialog(page).getByRole("button", { name: "Тэмцээн цуцлах" }).click();
  await expect(page.locator(".top .pill")).toHaveText("Цуцалсан");

  await page.goto("/tournaments");
  await page.getByRole("searchbox").fill(name);
  await expect(page.locator(".list li")).toHaveCount(1);
});

test("the form keeps the text and shows the server's reason", async ({ page }) => {
  await loginAs(page, "/tournaments/new");
  await page.getByRole("button", { name: "Нийтлэх" }).click();
  await expect(page.locator(".form-error")).toBeVisible();
  await page.getByLabel("Тэмцээний нэр").fill("Буруу өдөр");
  await page.getByLabel("Байршил").fill("Танхим");
  await page.getByLabel("Болох өдөр").fill(day(10));
  await page.getByLabel("Бүртгэл хаах өдөр").fill(day(40));
  await page.getByRole("button", { name: "Нийтлэх" }).click();
  await expect(page.locator(".form-error")).toBeVisible();
  await expect(page.getByLabel("Тэмцээний нэр")).toHaveValue("Буруу өдөр");
});

test("add wrestlers, remove one with a reason, add again, draw locks both", async ({ page }) => {
  const t = await makeTournament(2, { close: false });
  const [a, b] = await makeWrestlers(2, "Нэмэх");
  await loginAs(page, `/tournaments/${t.id}`);
  await page.getByRole("button", { name: "Бөх нэмэх" }).click();
  for (const w of [a, b]) {
    await dialog(page).getByRole("searchbox").fill(w.name);
    await dialog(page).getByRole("checkbox", { name: w.name }).check();
  }
  await expect(dialog(page)).toContainText("2 сонгосон");

  // Someone else adds one of them first: nothing is added, the reason is shown, the choice stays
  await call("POST", `/tournaments/${t.id}/entries`, { wrestlerIds: [a.id] });
  await dialog(page).getByRole("button", { name: "Нэмэх", exact: true }).click();
  await expect(dialog(page)).toContainText("Нэг ч бөх нэмэгдсэнгүй");
  await expect(dialog(page).locator(".list li")).toContainText(a.name);
  await expect(dialog(page)).toContainText("2 сонгосон");
  await dialog(page).getByRole("button", { name: "Сонголтоос хасах" }).click();
  await dialog(page).getByRole("button", { name: "Нэмэх", exact: true }).click();
  await expect(page.locator(".capacity")).toContainText("4 / 64 бөх");

  await page.getByRole("button", { name: `${b.name}: Хасах` }).click();
  await dialog(page).getByRole("button", { name: "Хасах" }).click();
  await expect(dialog(page)).toContainText("Шалтгаанаа бичнэ үү");
  await dialog(page).getByLabel(/Шалтгаан/).fill("Гэмтсэн");
  await dialog(page).getByRole("button", { name: "Хасах" }).click();
  const gone = page.locator(".list li", { hasText: b.name });
  await expect(gone).toContainText("Хасагдсан: Гэмтсэн");
  await gone.getByRole("button", { name: "Дахин нэмэх" }).click();
  await dialog(page).getByRole("button", { name: "Дахин нэмэх" }).click();
  await expect(page.getByRole("button", { name: `${b.name}: Хасах` })).toBeEnabled();

  await page.getByRole("button", { name: "Бүртгэл хаах" }).click();
  await dialog(page).getByRole("button", { name: "Бүртгэл хаах" }).click();
  await page.getByRole("button", { name: "Оноолт хийх" }).click();
  await dialog(page).getByRole("button", { name: "Оноолт хийх" }).click();
  await expect(page.getByText("1-р давааны оноолт", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Бөх нэмэх" })).toBeDisabled();
  await expect(page.getByRole("button", { name: `${b.name}: Хасах` })).toBeDisabled();

  await page.getByRole("button", { name: "Батлаад эхлүүлэх" }).click();
  for (const m of (await get(t.id)).rounds[0].matches) await expect(dialog(page)).toContainText(`${m.red.name} – ${m.blue!.name}`);
  await dialog(page).getByRole("button", { name: "Батлаад эхлүүлэх" }).click();
  await expect(page).toHaveURL(/\/results\?t=/);
  await expect(page.locator(".arena")).toBeVisible();
});
