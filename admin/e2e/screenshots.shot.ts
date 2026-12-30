import { expect, type Page, test } from "@playwright/test";
import path from "node:path";
import { call, day, dialog, expectNoSideScroll, get, loginAs, makeMeeting, makeSeason, makeTournament, matchesOf, playBouts, playRound, result, row, search, win } from "./helpers";

// npm run screenshots → admin/screenshots/<width>-<name>.png (git-ignored)
const SIZES = [
  [1280, 800],
  [1024, 768],
];
type Item = { id: number; name: string; status: string };

async function shoot(page: Page, name: string) {
  await page.locator(".spinner").first().waitFor({ state: "detached" });
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    // The tall page is captured whole; a dialog is captured as seen
    const modal = await dialog(page).count();
    await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode().catch(() => {}))));
    await expectNoSideScroll(page);
    await page.screenshot({ path: path.join(__dirname, "..", "screenshots", `${width}-${name}.png`), fullPage: !modal, animations: "disabled" });
  }
}

test("screenshots", async ({ page, context }) => {
  test.setTimeout(180_000);
  await page.goto("/login");
  await shoot(page, "01-login");
  const { items } = await call<{ items: Item[] }>("GET", "/tournaments");
  const winter = items.find((t) => t.name.startsWith("Өвлийн"))!;
  const live = items.find((t) => t.status === "live")!;

  await loginAs(page, "/results");
  await win(page, (await matchesOf(live.id)).find((m) => m.status === "live")!.red.name).waitFor();
  await shoot(page, "02-results");
  await page.locator(".undo").getByRole("button").click();
  await shoot(page, "03-results-undo-confirm");

  const go = async (url: string, name: string) => {
    await page.goto(url);
    await page.locator(".main h1").waitFor();
    await page.locator(".list li, form .field, .arena").first().waitFor();
    await shoot(page, name);
  };
  await go("/requests", "10-requests-entries");
  await page.getByRole("button", { name: "Татгалзах" }).first().click();
  await shoot(page, "11-requests-reject");
  await go("/requests?tab=roles", "12-requests-roles");
  await page.getByRole("button", { name: "Зөвшөөрөх" }).first().click();
  await shoot(page, "13-requests-role-approve");
  await go("/requests?tab=titles", "14-requests-titles");
  await go("/requests?tab=profiles", "15-requests-profiles");
  await page.goto("/tournaments/new");
  await page.getByLabel("Тэмцээний нэр").fill("Хаврын цом");
  await page.getByLabel("Болох өдөр").fill("2027-03-13");
  await page.getByLabel("Бүртгэл хаах өдөр").fill("2027-03-01");
  await page.getByLabel("Байршил").fill("Бөхийн өргөө, Улаанбаатар");
  await page.getByRole("button", { name: "256" }).click();
  await shoot(page, "20-tournament-new");
  await go("/tournaments", "21-tournaments");
  await go(`/tournaments/${winter.id}`, "22-tournament-registration");
  await page.getByRole("button", { name: "Бөх нэмэх" }).click();
  await dialog(page).getByRole("checkbox").first().waitFor();
  await shoot(page, "23-tournament-add");
  await go(`/tournaments/${winter.id}/edit`, "24-tournament-edit");

  const { items: people } = await call<{ items: Item[] }>("GET", `/wrestlers?q=${encodeURIComponent("Ж.Хасбаатар")}`);
  await go("/wrestlers", "30-wrestlers");
  await go(`/wrestlers/${people[0].id}`, "31-wrestler");
  await page.getByRole("button", { name: /устгах$/ }).first().click();
  await dialog(page).getByRole("button", { name: "Устгах" }).click();
  await dialog(page).getByText("Одоогийн цолыг шалгана уу").waitFor();
  await shoot(page, "32-wrestler-title-check");
  await go("/wrestlers/new", "33-wrestler-new");
  await go("/settings", "40-settings-staff");
  await go("/settings?tab=points", "41-settings-points");
  await page.getByRole("button", { name: "Засах" }).first().click();
  await shoot(page, "42-settings-rule");

  // The first draw, then a lost connection and the final, on the demo tournaments
  await call("POST", `/tournaments/${winter.id}/close`);
  await call("POST", `/tournaments/${winter.id}/draw`);
  await go(`/tournaments/${winter.id}`, "25-tournament-draw");
  await page.goto(`/results?t=${live.id}`);
  const m = (await matchesOf(live.id)).find((x) => x.status === "live")!;
  await win(page, m.red.name).waitFor();
  await context.setOffline(true);
  await win(page, m.red.name).click();
  await page.locator(".unsent").waitFor();
  expect(await page.locator(".arena img").evaluateAll((l) => l.map((i) => (i as HTMLImageElement).naturalWidth > 0))).toEqual([true, true]);
  await shoot(page, "04-results-unsent");
  await context.setOffline(false);
  await page.locator(".unsent .gold:enabled").waitFor();
  await shoot(page, "05-results-unsent-ready");
  await page.getByRole("button", { name: "Устгах" }).click();
  await playRound(live.id);
  await page.locator(".draw").waitFor();
  await shoot(page, "06-results-round-done");
  for (let t = await get(live.id); !t.finalDone; t = await get(live.id)) {
    await call("POST", `/tournaments/${live.id}/confirm-round`, { round: t.currentRound, drawKey: t.drawKey });
    await playRound(live.id);
  }
  await page.getByRole("button", { name: "Тэмцээн дуусгах" }).waitFor();
  await shoot(page, "07-results-final");
  await page.getByRole("button", { name: "Тэмцээн дуусгах" }).click();
  await shoot(page, "08-results-finish-confirm");

  // 64 wrestlers, as staff see them: only the visible part of the page
  const big = await makeTournament(64, { live: true });
  const ms = await matchesOf(big.id);
  for (const m of ms.slice(0, 6)) await result(m);
  for (const m of ms.slice(6, 9)) await call("POST", `/matches/${m.id}/start`);
  const m20 = ms[19];
  const view = (name: string) => page.screenshot({ path: path.join(__dirname, "..", "screenshots", `${page.viewportSize()!.width}-${name}.png`), animations: "disabled" });
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await page.goto(`/results?t=${big.id}`);
    await row(page, m20.red.name).scrollIntoViewIfNeeded();
    await view("50-results-64-list");
    await row(page, m20.red.name).click();
    await expect(win(page, m20.red.name)).toBeEnabled();
    await expect(win(page, m20.blue!.name)).toBeInViewport({ ratio: 1 });
    await view("51-results-64-match-20");
    await search(page).fill(m20.red.name);
    await expect(page.locator(".rows li")).toHaveCount(1);
    await search(page).scrollIntoViewIfNeeded();
    await view("52-results-64-search");
  }
});

// Every team and wrestler here is made up
test("screenshots: Алтан цом", async ({ page, context }) => {
  test.setTimeout(120_000);
  const made = await makeSeason(4);
  const old = await makeMeeting({ live: false, date: day(-9), made });
  await call("POST", `/altan/meetings/${old.id}/score`, { homeScore: 17, awayScore: 8, seenNo: null });
  const next = await makeMeeting({ live: false, date: day(9), round: 3, made });
  const live = await makeMeeting({ round: 2, made });
  await playBouts(live.id, 11);
  await loginAs(page, "/altan");
  await page.locator(".arena").waitFor();
  await shoot(page, "50-altan-results");
  await page.getByRole("button", { name: "Бөх солих" }).click();
  await shoot(page, "51-altan-substitute");
  await page.goto(`/altan?tab=results&m=${next.id}`);
  for (const w of [...made.teams[0].members.slice(0, 5), ...made.teams[1].members.slice(2, 5)]) await page.getByRole("button", { name: w.name }).click();
  await shoot(page, "52-altan-lineup");
  await page.goto("/altan?tab=meetings");
  await page.locator(".standings td").first().waitFor();
  await shoot(page, "53-altan-meetings");
  await page.getByRole("button", { name: "Уулзалт нэмэх" }).click();
  await shoot(page, "54-altan-meeting-new");
  await page.goto("/altan?tab=teams");
  await page.locator(".list li").first().waitFor();
  await shoot(page, "55-altan-teams");
  await page.goto(`/altan?tab=teams&team=${made.teams[0].id}`);
  await page.getByLabel("Богино нэр").waitFor();
  await shoot(page, "56-altan-team");
  await page.goto("/altan?tab=season");
  await page.locator(".facts").waitFor();
  await shoot(page, "57-altan-season");
  await page.goto(`/altan?tab=results&m=${live.id}`);
  await page.locator(".arena").waitFor();
  await context.setOffline(true);
  await page.locator(".win").first().click();
  await page.locator(".unsent").waitFor();
  await shoot(page, "58-altan-unsent");
  await context.setOffline(false);
  await playBouts(live.id, 25, "away");
  await expect(page.getByText("Бүх барилдаан дууслаа")).toBeVisible({ timeout: 10_000 });
  await shoot(page, "59-altan-all-done");
});
