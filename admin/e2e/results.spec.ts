import { expect, test } from "@playwright/test";
import { call, dialog, get, loginAs, makeTournament, matchesOf, playRound, result, STAFF, win } from "./helpers";

test("result: one tap saves, undo names the pair, winner and round", async ({ page }) => {
  const t = await makeTournament(4, { live: true });
  const [m1, m2] = await matchesOf(t.id);
  await loginAs(page, `/results?t=${t.id}`, STAFF);
  await expect(page.getByText(`${t.name}, 1-р даваа`)).toBeVisible();
  await expect(page.getByText("1-р барилдаан, нийт 2")).toBeVisible();
  await win(page, m1.blue!.name).click();
  await expect(page.locator(".undo")).toContainText(m1.blue!.name);
  await expect(win(page, m2.red.name)).toBeVisible();
  expect((await matchesOf(t.id))[0].winnerId).toBe(m1.blue!.id);

  await page.locator(".undo").getByRole("button", { name: "Буцаах" }).click();
  await expect(dialog(page)).toContainText("1-р давааны");
  await expect(dialog(page)).toContainText(`${m1.red.name} – ${m1.blue!.name}`);
  await expect(dialog(page)).toContainText(`${m1.blue!.name} ялсан`);
  await dialog(page).getByRole("button", { name: "Дүнг буцаах" }).click();
  await expect(page.locator(".undo")).toHaveCount(0);
  expect((await matchesOf(t.id))[0].winnerId).toBeNull();
});

test("a second tap within a second does nothing, also on the next pair", async ({ page }) => {
  const t = await makeTournament(8, { live: true });
  const [m1, m2] = await matchesOf(t.id);
  await loginAs(page, `/results?t=${t.id}`);
  // The same place on the screen, faster than a person could mean it
  const box = (await win(page, m1.red.name).boundingBox())!;
  const at = [box.x + box.width / 2, box.y + box.height / 2] as const;
  for (let i = 0; i < 8; i++) {
    await page.mouse.click(...at);
    await page.waitForTimeout(60);
  }
  await expect(win(page, m2.red.name)).toBeVisible();
  let now = await matchesOf(t.id);
  expect(now.filter((m) => m.status === "done").map((m) => m.id)).toEqual([m1.id]);
  await expect(win(page, m2.red.name)).toBeEnabled();
  await win(page, m2.red.name).click();
  await expect(page.locator(".undo")).toContainText(m2.red.name);
  now = await matchesOf(t.id);
  expect(now.filter((m) => m.status === "done")).toHaveLength(2);
});

test("any match can be chosen, and polling keeps it on screen", async ({ page }) => {
  const t = await makeTournament(8, { live: true });
  const ms = await matchesOf(t.id);
  await loginAs(page, `/results?t=${t.id}`);
  await page.locator(".rows").getByRole("button", { name: new RegExp(ms[2].red.name) }).click();
  await expect(win(page, ms[2].red.name)).toBeVisible();
  await page.getByRole("button", { name: "Эхлүүлэх" }).click();
  await expect(page.locator(".arena").getByText("Одоо")).toBeVisible();
  // Another mat finishes meanwhile
  await result(ms[0], ms[0].red.id, STAFF);
  await expect(page.locator(".rows .won")).toContainText(ms[0].red.name, { timeout: 8000 });
  await expect(win(page, ms[2].red.name)).toBeVisible();
});

test("round done: swap, confirm with all pairs, take the draw back, finish", async ({ page }) => {
  const t = await makeTournament(8, { live: true });
  await playRound(t.id, 1);
  const last = (await matchesOf(t.id)).find((m) => m.status !== "done")!;
  await loginAs(page, `/results?t=${t.id}`);
  await win(page, last.red.name).click();
  await expect(page.getByText("1-р даваа дууслаа")).toBeVisible();
  await expect(page.getByText("4 бөх 2-р даваанд гарлаа.")).toBeVisible();

  const [a, b] = await matchesOf(t.id);
  const draw = page.locator(".draw");
  await draw.getByRole("button", { name: a.red.name }).click();
  await draw.getByRole("button", { name: b.blue!.name }).click();
  await expect(page.locator(".swap-bar")).toContainText(a.red.name);
  await expect(page.locator(".swap-bar")).toContainText(b.blue!.name);
  await page.getByRole("button", { name: "Байрыг нь солих" }).click();
  await expect(draw.locator("li").first()).toContainText(b.blue!.name);

  const confirm = async () => {
    await page.getByRole("button", { name: "Батлаад эхлүүлэх" }).click();
    await expect(dialog(page)).toContainText("2-р давааг");
    for (const m of await matchesOf(t.id)) await expect(dialog(page)).toContainText(`${m.red.name} – ${m.blue!.name}`);
    await dialog(page).getByRole("button", { name: "Батлаад эхлүүлэх" }).click();
    await expect(page.locator(".arena")).toBeVisible();
  };
  await confirm();
  expect((await get(t.id)).roundConfirmed).toBe(true);

  // Take it back until the first match starts
  await page.getByRole("button", { name: "Оноолтыг засах" }).click();
  await expect(dialog(page)).toContainText("2-р давааны");
  await dialog(page).getByRole("button", { name: "Оноолтыг засах" }).click();
  await expect(page.getByText("2-р давааны оноолт", { exact: true })).toBeVisible();
  expect((await get(t.id)).roundConfirmed).toBe(false);
  await confirm();
  await page.getByRole("button", { name: "Эхлүүлэх" }).click();
  await expect(page.getByRole("button", { name: "Оноолтыг засах" })).toHaveCount(0);

  // To the end
  await playRound(t.id);
  const drawn = await get(t.id);
  await call("POST", `/tournaments/${t.id}/confirm-round`, { round: 3, drawKey: drawn.drawKey });
  const [final] = await matchesOf(t.id);
  await expect(page.getByText(`${t.name}, 3-р даваа`)).toBeVisible();
  await expect(win(page, final.red.name)).toBeVisible();
  await expect(win(page, final.red.name)).toBeEnabled();
  await win(page, final.red.name).click();
  await expect(page.getByText(`${final.red.name} түрүүллээ`)).toBeVisible();
  await page.getByRole("button", { name: "Тэмцээн дуусгах" }).click();
  await expect(dialog(page)).toContainText("оноо одоо бичигдэнэ");
  await expect(dialog(page)).toContainText("буцаах, засах боломжгүй");
  await dialog(page).getByRole("button", { name: "Тэмцээн дуусгах" }).click();
  await expect(page.getByText(`${t.name} дууслаа`)).toBeVisible();
  expect((await get(t.id)).status).toBe("finished");
});

test("undo after the round ended warns that the next draw is removed", async ({ page }) => {
  const t = await makeTournament(4, { live: true });
  await playRound(t.id);
  await loginAs(page, `/results?t=${t.id}`);
  await page.locator(".undo").getByRole("button", { name: "Буцаах" }).click();
  await expect(dialog(page)).toContainText("2-р давааны оноолт (1 хос) устаж");
  await dialog(page).getByRole("button", { name: "Дүнг буцаах" }).click();
  await expect(page.getByText(`${t.name}, 1-р даваа`)).toBeVisible();
  expect((await get(t.id)).currentRound).toBe(1);
});

test("unsent result: survives a reload, is never sent by itself, and is resent by hand", async ({ page, context }) => {
  const t = await makeTournament(4, { live: true });
  const [m1, m2] = await matchesOf(t.id);
  await loginAs(page, `/results?t=${t.id}`);
  await expect(win(page, m1.red.name)).toBeVisible();
  await context.setOffline(true);
  await win(page, m1.red.name).click();
  const panel = page.locator(".unsent");
  await expect(panel).toContainText("Дүн илгээгдээгүй");
  await expect(panel).toContainText(`${m1.red.name} – ${m1.blue!.name}`);
  await expect(panel).toContainText(`Таны сонгосон ялагч: ${m1.red.name}`);
  await expect(panel.getByRole("button", { name: "Дахин илгээх" })).toBeDisabled();
  // Other mats are not blocked
  await expect(win(page, m2.red.name)).toBeVisible();

  await context.setOffline(false);
  await page.reload();
  await expect(panel).toContainText("Холболт сэргэлээ");
  await page.waitForTimeout(6000);
  expect((await matchesOf(t.id))[0].winnerId).toBeNull();
  await panel.getByRole("button", { name: "Дахин илгээх" }).click();
  await expect(panel).toHaveCount(0);
  await expect(page.locator(".undo")).toContainText(m1.red.name);
  expect((await matchesOf(t.id))[0].winnerId).toBe(m1.red.id);
});

test("unsent result: another staff member entered a different winner meanwhile", async ({ page, context }) => {
  const t = await makeTournament(4, { live: true });
  const [m1] = await matchesOf(t.id);
  await loginAs(page, `/results?t=${t.id}`);
  await expect(win(page, m1.red.name)).toBeVisible();
  await context.setOffline(true);
  await win(page, m1.red.name).click();
  const panel = page.locator(".unsent");
  await expect(panel).toContainText("Дүн илгээгдээгүй");
  await result(m1, m1.blue!.id, STAFF);
  await context.setOffline(false);
  await expect(panel).toContainText(`Өөр дүн орсон байна: ${m1.blue!.name} ялсан (Тест Ажилтан)`);
  await expect(panel).toContainText(`Таны сонголт (${m1.red.name}) илгээгдээгүй`);
  await expect(panel.getByRole("button", { name: "Дахин илгээх" })).toHaveCount(0);
  await panel.getByRole("button", { name: "Ойлголоо" }).click();
  await expect(panel).toHaveCount(0);
  expect((await matchesOf(t.id))[0].winnerId).toBe(m1.blue!.id);
});

test("unsent result: dropped when it was entered and undone, and when the answer alone was lost", async ({ page, context }) => {
  const t = await makeTournament(4, { live: true });
  const [m1, m2] = await matchesOf(t.id);
  await loginAs(page, `/results?t=${t.id}`);
  await expect(win(page, m1.red.name)).toBeVisible();
  await context.setOffline(true);
  await win(page, m1.red.name).click();
  const panel = page.locator(".unsent");
  await expect(panel).toBeVisible();
  await result(m1, m1.red.id, STAFF);
  await call("POST", `/matches/${m1.id}/undo`, undefined, STAFF);
  await context.setOffline(false);
  await expect(panel).toContainText("дараа нь буцаагдсан");
  await panel.getByRole("button", { name: "Ойлголоо" }).click();

  // The server saved it, but the answer never came back
  await page.route("**/matches/*/result", async (route) => {
    await route.fetch();
    await route.abort();
  });
  await page.locator(".rows").getByRole("button", { name: new RegExp(m2.red.name) }).click();
  await win(page, m2.red.name).click();
  await expect(panel).toContainText(`Дүн аль хэдийн орсон байна: ${m2.red.name} ялсан`);
});

test("result conflict: someone was faster by a moment", async ({ page }) => {
  const t = await makeTournament(4, { live: true });
  const [m1] = await matchesOf(t.id);
  await loginAs(page, `/results?t=${t.id}`);
  await expect(win(page, m1.red.name)).toBeVisible();
  await page.route("**/matches/*/result", async (route) => {
    await result(m1, m1.blue!.id, STAFF);
    await route.continue();
  });
  await win(page, m1.red.name).click();
  await expect(page.locator(".unsent")).toContainText(`Өөр дүн орсон байна: ${m1.blue!.name} ялсан`);
});
