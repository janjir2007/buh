import { expect, test } from "@playwright/test";
import { API, call, dialog, get, loginAs, makeTournament, matchesOf, playRound, result, row, search, STAFF, win } from "./helpers";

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
  await page.getByRole("button", { name: "Дууссан (1)" }).click({ timeout: 8000 });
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

test("64 wrestlers: live, next, finished in order; search; match 20 opens with both buttons in view", async ({ page }) => {
  const t = await makeTournament(64, { live: true });
  const ms = await matchesOf(t.id);
  await result(ms[0]);
  await result(ms[1]);
  for (const i of [9, 4]) await call("POST", `/matches/${ms[i].id}/start`);
  await loginAs(page, `/results?t=${t.id}`);
  const rows = page.locator(".rows li");
  await expect(rows).toHaveCount(30);
  await expect(rows.nth(0)).toContainText(ms[4].red.name);
  await expect(rows.nth(1)).toContainText(ms[9].red.name);
  await expect(rows.nth(2)).toContainText(ms[2].red.name);
  const finished = page.getByRole("button", { name: "Дууссан (2)" });
  await expect(finished).toHaveAttribute("aria-expanded", "false");
  await finished.click();
  await expect(rows).toHaveCount(32);
  await expect(rows.nth(30)).toContainText(ms[0].red.name);
  await finished.click();
  await expect(rows).toHaveCount(30);

  // Far down the list, without the search
  const m = ms[19];
  const seen = async () => {
    for (const c of [m.red, m.blue!]) await expect(win(page, c.name)).toBeInViewport({ ratio: 1 });
    await expect(page.locator(".undo")).toBeInViewport({ ratio: 1 });
  };
  await row(page, m.red.name).scrollIntoViewIfNeeded();
  if (page.viewportSize()!.width >= 1280) {
    // Only the list scrolls
    await expect(page.locator(".arena")).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)).toBeLessThanOrEqual(0);
  }
  // A quick double tap opens the match and never picks a winner
  await row(page, m.red.name).dblclick();
  await seen();
  if (page.viewportSize()!.width < 1280) {
    // Back to the list, where the next pick is
    await page.getByRole("button", { name: "Жагсаалт руу буцах" }).click();
    await expect(search(page)).toBeInViewport({ ratio: 1 });
    await expect(row(page, m.red.name)).toBeInViewport({ ratio: 1 });
    await expect(win(page, m.red.name)).not.toBeInViewport();
  }

  // By either name, also in small letters
  await search(page).fill(m.blue!.name.toLowerCase());
  await expect(rows).toHaveCount(1);
  await row(page, m.blue!.name).click();
  await seen();
  await expect(win(page, m.red.name)).toBeEnabled();
  expect((await matchesOf(t.id))[19].status).toBe("pending");
  await win(page, m.red.name).click();
  await expect(page.locator(".undo")).toContainText(m.red.name);
  // The search is over: the whole list is back
  await expect(search(page)).toHaveValue("");
  await expect(rows).toHaveCount(29);

  // A finished match is found too; an unknown name says so
  await search(page).fill(m.blue!.name);
  await expect(rows).toHaveCount(1);
  await expect(rows.locator(".won")).toContainText(m.red.name);
  await search(page).fill("Байхгүй");
  await expect(page.getByText("Ийм нэртэй бөх энэ даваанд алга")).toBeVisible();
});

test("1024 wrestlers: 512 matches stay fast", async ({ page }) => {
  test.setTimeout(120_000);
  const t = await makeTournament(1024, { live: true });
  const ms = await matchesOf(t.id);
  const loaded = Date.now();
  await loginAs(page, `/results?t=${t.id}`);
  const rows = page.locator(".rows li");
  await expect(rows).toHaveCount(512);
  const times: Record<string, number> = { load: Date.now() - loaded };
  // Measured in the browser: from the tap until the page has drawn the answer
  const timed = async (name: string, max: number, act: () => Promise<unknown>) => {
    const from = Date.now();
    await act();
    times[name] = Date.now() - from;
    expect(times[name], name).toBeLessThan(max);
  };
  const m = ms[400];
  await timed("search", 1500, async () => {
    await search(page).fill(m.red.name);
    await expect(rows).toHaveCount(1);
  });
  await timed("clear", 1500, async () => {
    await search(page).fill("");
    await expect(rows).toHaveCount(512);
  });
  await row(page, m.red.name).scrollIntoViewIfNeeded();
  await timed("pick", 1000, async () => {
    await row(page, m.red.name).click();
    await expect(win(page, m.blue!.name)).toBeInViewport({ ratio: 1 });
  });
  await expect(win(page, m.red.name)).toBeEnabled();
  await timed("result", 2000, async () => {
    await win(page, m.red.name).click();
    await expect(page.locator(".undo")).toContainText(m.red.name);
  });
  // The refresh every 5 seconds must not freeze the page
  const longest = await page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        let max = 0;
        new PerformanceObserver((l) => l.getEntries().forEach((e) => (max = Math.max(max, e.duration)))).observe({ type: "longtask" });
        setTimeout(() => resolve(max), 7000);
      }),
  );
  times.longestFreeze = Math.round(longest);
  expect(longest).toBeLessThan(200);
  console.log(`512 matches, ms: ${JSON.stringify(times)}`);
});

test('a wrestler taps "Би танхимд ирлээ" in the app: the staff see "Ирсэн", and it goes away on "Болих"', async ({ page }) => {
  const app = async (method: string, path: string, body: unknown, token = "") => {
    const res = await fetch(`${API}/api/app${path}`, { method, headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
    const data = await res.json();
    expect(res.ok, `${method} ${path}: ${JSON.stringify(data)}`).toBe(true);
    return data;
  };
  const { token, user } = await app("POST", "/auth/login", { phone: "88110000", password: process.env.E2E_DEMO_PASSWORD });
  const t = await makeTournament(3, { close: false });
  await call("POST", `/tournaments/${t.id}/entries`, { wrestlerIds: [user.wrestler.id] });
  await call("POST", `/tournaments/${t.id}/close`);
  const drawn = await call<{ drawKey: string }>("POST", `/tournaments/${t.id}/draw`);
  await call("POST", `/tournaments/${t.id}/start`, { drawKey: drawn.drawKey });
  const m = (await matchesOf(t.id)).find((x) => [x.red.id, x.blue!.id].includes(user.wrestler.id))!;
  const name = m.red.id === user.wrestler.id ? m.red.name : m.blue!.name;

  await loginAs(page, `/results?t=${t.id}`, STAFF);
  await row(page, name).click();
  await expect(win(page, name)).toBeVisible();
  const fighter = page.locator(".fighter", { has: win(page, name) });
  await expect(page.getByText("Ирсэн", { exact: true })).toHaveCount(0);
  await app("POST", "/bukh/ready", { matchId: m.id }, token);
  await expect(fighter.getByText("Ирсэн", { exact: true })).toBeVisible();
  await expect(page.locator(".fighter").getByText("Ирсэн", { exact: true })).toHaveCount(1);
  await app("DELETE", "/bukh/ready", { matchId: m.id }, token);
  await expect(page.getByText("Ирсэн", { exact: true })).toHaveCount(0);
});
