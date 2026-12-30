import path from "node:path";
import { expect, test } from "@playwright/test";
import type { Meeting, SeasonTeam } from "../src/lib/types";
import { call, closeSeason, day, dialog, expectNoSideScroll, loginAs, makeMeeting, makeSeason, makeTournament, makeWrestlers, matchesOf, meeting, playBouts, row, STAFF, uid, win } from "./helpers";

const IMAGE = path.join(__dirname, "..", "public", "steppe.jpg");
const score = "Оноо";

test("season and teams: created, filled, started by the owner; staff has no season tab", async ({ page }) => {
  await closeSeason();
  const tag = uid();
  const people = await makeWrestlers(6, "Х.Эрдэнэ");
  await loginAs(page, "/altan?tab=season");
  await page.getByRole("button", { name: "Шинэ улирал" }).click();
  await dialog(page).getByLabel("Нэр").fill(`Улирал ${tag}`);
  await dialog(page).getByLabel("Уулзалтад баг бүрээс барилдах бөх").fill("4");
  await dialog(page).getByRole("button", { name: "Хадгалах" }).click();
  await expect(dialog(page)).toContainText("сондгой");
  await dialog(page).getByLabel("Уулзалтад баг бүрээс барилдах бөх").fill("5");
  await dialog(page).getByRole("button", { name: "Хадгалах" }).click();
  await expect(page.getByRole("heading", { name: `Улирал ${tag}` })).toBeVisible();
  await expect(page.locator(".facts")).toContainText("13");
  await expectNoSideScroll(page);

  await page.getByRole("button", { name: "Багууд", exact: true }).click();
  await page.getByRole("button", { name: "Баг нэмэх" }).click();
  await dialog(page).getByLabel("Багийн нэр").fill(`Зохиомол баг ${tag}`);
  await dialog(page).getByLabel("2 үсэг").fill("зб");
  await dialog(page).getByRole("button", { name: "Нэмэх" }).click();
  await expect(page.getByRole("heading", { name: `Зохиомол баг ${tag}` })).toBeVisible();

  // Members: search existing wrestlers, choose the captain, save all at once
  await page.getByRole("button", { name: "Бөх нэмэх" }).click();
  await dialog(page).getByRole("searchbox").fill(people[0].name.split(" ")[1]);
  for (const w of people) await dialog(page).getByRole("button", { name: `${w.name}: нэмэх` }).click();
  await dialog(page).getByRole("button", { name: "Болсон" }).click();
  await page.getByRole("radio", { name: `${people[1].name}: ахлагч` }).check();
  await page.getByRole("button", { name: `${people[5].name}: хасах` }).click();
  await page.getByRole("button", { name: "Бөхчүүдийг хадгалах" }).click();
  await expect(page.locator(".swap-bar")).toHaveCount(0);

  await page.getByRole("button", { name: "Дасгалжуулагч нэмэх" }).click();
  await dialog(page).getByLabel("Нэр").fill("Д.Дасгалжуулагч");
  await dialog(page).getByLabel("Гавьяат").check();
  await dialog(page).getByRole("button", { name: "Хадгалах" }).click();
  await expect(page.getByText("гавьяат", { exact: true })).toBeVisible();
  await page.getByLabel("Д.Дасгалжуулагч: зураг").setInputFiles(IMAGE);
  await expect(page.getByText("Зураг солих")).toBeVisible();

  await page.getByLabel("Лого оруулах").setInputFiles(IMAGE);
  await expect(page.locator(".box .tile img")).toBeVisible();
  await page.getByRole("button", { name: "Лого хасах" }).click();
  await expect(page.locator(".box .tile img")).toHaveCount(0);
  await page.getByLabel("Богино нэр").fill("Зохиомол");
  await page.getByRole("button", { name: "Компани нэмэх" }).click();
  await page.getByLabel("1-р компанийн нэр").fill("Зохиомол ХХК");
  await page.getByLabel("1-р компани байгуулагдсан он").fill("1999");
  await page.getByRole("button", { name: "Мэдээллийг хадгалах" }).click();
  await expect(page.getByText("Багийн мэдээлэл хадгалагдлаа.")).toBeVisible();
  await expectNoSideScroll(page);
  const season = (await call<{ id: number; name: string }[]>("GET", "/altan/seasons")).find((s) => s.name === `Улирал ${tag}`)!;
  const [saved] = await call<SeasonTeam[]>("GET", `/altan/seasons/${season.id}/teams`);
  expect(saved.members.map((m) => [m.id, m.captain])).toEqual(people.slice(0, 5).map((w, i) => [w.id, i === 1]));
  expect(saved.team).toMatchObject({ shortName: "Зохиомол", letters: "ЗБ", companies: [{ name: "Зохиомол ХХК", since: 1999 }] });
  expect(saved.coaches[0]).toMatchObject({ honored: true, photo: expect.stringContaining("/uploads/") });

  // One team is not enough: the reason stays in the dialog
  await page.getByRole("button", { name: "Улирал", exact: true }).click();
  await page.getByRole("button", { name: "Улирлыг эхлүүлэх" }).click();
  await dialog(page).getByRole("button", { name: "Эхлүүлэх" }).click();
  await expect(dialog(page)).toContainText("2 баг");
  await dialog(page).getByRole("button", { name: "Болих" }).click();
  await page.getByRole("button", { name: "Устгах" }).click();
  await dialog(page).getByRole("button", { name: "Устгах" }).click();
  await expect(page.getByText("Улирал устлаа.")).toBeVisible();
});

test("staff: no season tab, no reopening", async ({ page }) => {
  const { id } = await makeMeeting();
  await playBouts(id, 25);
  await call("POST", `/altan/meetings/${id}/finish`);
  await loginAs(page, "/altan?tab=season", STAFF);
  await expect(page.getByRole("button", { name: "Уулзалтууд", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Улирал", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Уулзалтууд", exact: true }).click();
  await expect(page.getByText("25:0")).toBeVisible();
  await expect(page.getByRole("button", { name: "Дахин нээх" })).toHaveCount(0);
});

test("a whole meeting: line-up, results, undo, substitution, finish, reopen", async ({ page }) => {
  test.setTimeout(120_000);
  const { id, season, home, away } = await makeMeeting({ live: false });
  await loginAs(page, `/altan?m=${id}`);
  const start = page.getByRole("button", { name: "Уулзалтыг эхлүүлэх" });
  await expect(start).toBeDisabled();
  for (const t of [home, away]) for (const w of t.members.slice(0, 5)) await page.getByRole("button", { name: w.name }).click();
  // Five are chosen: a sixth cannot be added
  await expect(page.getByRole("button", { name: home.members[5].name })).toBeDisabled();
  await page.getByRole("button", { name: "Бүрэлдэхүүн хадгалах" }).click();
  await expect(start).toBeEnabled();
  await start.click();
  await dialog(page).getByRole("button", { name: "Эхлүүлэх" }).click();

  const [h, a] = [home.members, away.members];
  // Used live in the hall: score, both buttons in view without scrolling, also with several meetings to choose from
  await makeMeeting({ live: false, round: 2, made: { season, teams: [home, away] } });
  await page.reload();
  await expect(page.getByLabel("Уулзалт", { exact: true })).toBeVisible();
  for (const target of [page.getByLabel(score), win(page, h[0].name), win(page, a[0].name)]) await expect(target).toBeInViewport({ ratio: 1 });
  await expect(page.getByText("1-р барилдаан, нийт 5")).toBeVisible();
  // Several bouts of the round can be live at once
  await page.getByRole("button", { name: "Эхлүүлэх" }).click();
  await expect(page.locator(".arena").getByText("Одоо")).toBeVisible();
  await row(page, h[1].name).click();
  await page.getByRole("button", { name: "Эхлүүлэх" }).click();
  await expect(page.locator(".rows .pill.red")).toHaveCount(2);
  await row(page, h[0].name).click();
  await win(page, h[0].name).click();
  await expect(page.getByLabel(score)).toContainText("1 : 0");
  await expect(page.locator(".undo")).toContainText(h[0].name);
  await page.locator(".undo").getByRole("button", { name: "Буцаах" }).click();
  await expect(dialog(page)).toContainText(`${h[0].name} – ${a[0].name}`);
  await dialog(page).getByRole("button", { name: "Дүнг буцаах" }).click();
  await expect(page.getByLabel(score)).toContainText("0 : 0");

  // Round 1 has started: the substitute comes in from round 2
  await page.getByRole("button", { name: "Бөх солих" }).click();
  await expect(dialog(page)).toContainText("2-р даваанаас");
  await dialog(page).getByLabel("Гарах бөх").selectOption({ label: h[0].name });
  await dialog(page).getByLabel("Орох бөх").selectOption({ label: h[6].name });
  await dialog(page).getByRole("button", { name: "Солих" }).click();
  await expect(dialog(page)).toHaveCount(0);
  await playBouts(id, 5);
  await expect(page.getByText("2-р даваа, нийт 5")).toBeVisible({ timeout: 10_000 });
  await expect(row(page, h[6].name)).toBeVisible();
  const now = await meeting(id);
  expect(now.bouts.filter((b) => b.home.id === h[0].id)).toHaveLength(1);
  expect(now.bouts.filter((b) => b.home.id === h[6].id)).toHaveLength(4);

  // 13 decides the winner, but all 25 are wrestled
  await playBouts(id, 8);
  await expect(page.getByLabel(score)).toContainText("Үлдсэн барилдаан үргэлжилнэ", { timeout: 10_000 });
  await playBouts(id, 12, "away");
  await expect(page.getByText("Бүх барилдаан дууслаа")).toBeVisible({ timeout: 10_000 });
  await expectNoSideScroll(page);
  await page.getByRole("button", { name: "Уулзалтыг дуусгах" }).click();
  await expect(dialog(page)).toContainText("13 : 12");
  await dialog(page).getByRole("button", { name: "Уулзалтыг дуусгах" }).click();
  await expect(page.getByText("Уулзалт дууссан")).toBeVisible();

  await page.getByRole("button", { name: "Уулзалтууд", exact: true }).click();
  const first = page.locator(".standings tbody tr").first();
  await expect(first).toContainText(home.team.shortName);
  await expect(first.locator("td").nth(2)).toHaveText("1");
  await page.getByRole("button", { name: "Дахин нээх" }).click();
  await dialog(page).getByRole("button", { name: "Дахин нээх" }).click();
  await expect(first.locator("td").nth(2)).toHaveText("0");
  expect((await meeting(id)).status).toBe("live");
});

test("unsent bout: survives a reload, never sent by itself, kept apart from tournaments", async ({ page, context }) => {
  const t = await makeTournament(4, { live: true });
  const { id } = await makeMeeting();
  const [b1, b2] = (await meeting(id)).bouts;
  await loginAs(page, `/altan?m=${id}`, STAFF);
  await expect(win(page, b1.home.name)).toBeVisible();
  await context.setOffline(true);
  await win(page, b1.home.name).click();
  const panel = page.locator(".unsent");
  await expect(panel).toContainText("Дүн илгээгдээгүй");
  await expect(panel).toContainText(`${b1.home.name} – ${b1.away.name}`);
  await expect(panel.getByRole("button", { name: "Дахин илгээх" })).toBeDisabled();
  // The other bouts are not blocked
  await expect(win(page, b2.home.name)).toBeVisible();
  await context.setOffline(false);
  await expect(panel.getByRole("button", { name: "Дахин илгээх" })).toBeEnabled({ timeout: 10_000 });
  await page.reload();
  await expect(panel.getByRole("button", { name: "Дахин илгээх" })).toBeEnabled({ timeout: 10_000 });
  // Connected again, reloaded, and still not sent
  expect((await meeting(id)).bouts[0].status).toBe("pending");
  // It stays on every tab here; tournaments show only a link and lose nothing
  await page.getByRole("button", { name: "Багууд", exact: true }).click();
  await expect(panel).toBeVisible();
  await page.goto(`/results?t=${t.id}`);
  await expect(win(page, (await matchesOf(t.id))[0].red.name)).toBeVisible();
  await expect(panel).toHaveCount(0);
  await page.getByRole("alert").filter({ hasText: "Алтан цомын илгээгдээгүй" }).click();
  await panel.getByRole("button", { name: "Дахин илгээх" }).click();
  await expect(panel).toHaveCount(0);
  expect((await meeting(id)).bouts[0].winnerId).toBe(b1.home.id);
  expect((await matchesOf(t.id)).every((m) => m.status === "pending")).toBe(true);
});

test("unsent bout: someone else entered it first, staff is told and nothing is overwritten", async ({ page, context }) => {
  const { id } = await makeMeeting();
  const [b] = (await meeting(id)).bouts;
  await loginAs(page, `/altan?m=${id}`, STAFF);
  await expect(win(page, b.home.name)).toBeVisible();
  await context.setOffline(true);
  await win(page, b.home.name).click();
  await expect(page.locator(".unsent")).toBeVisible();
  await call("POST", `/altan/bouts/${b.id}/result`, { winnerId: b.away.id });
  await context.setOffline(false);
  await expect(page.locator(".unsent.info")).toContainText(`Өөр дүн орсон байна: ${b.away.name} ялсан`, { timeout: 10_000 });
  await page.getByRole("button", { name: "Ойлголоо" }).click();
  await expect(page.locator(".unsent")).toHaveCount(0);
  expect((await meeting(id)).bouts[0].winnerId).toBe(b.away.id);
});

test("meetings: add, edit, final score only, correct it, cancel", async ({ page }) => {
  const { season, teams } = await makeSeason(3);
  await loginAs(page, "/altan?tab=meetings", STAFF);
  await page.getByRole("button", { name: "Уулзалт нэмэх" }).click();
  await dialog(page).getByLabel("Эхний баг").selectOption({ label: teams[0].team.name });
  await dialog(page).getByLabel("Хоёр дахь баг").selectOption({ label: teams[1].team.name });
  await dialog(page).getByLabel("Өдөр").fill(day(-3));
  await dialog(page).getByLabel("Байршил").fill("Танхим");
  await dialog(page).getByRole("button", { name: "Хадгалах" }).click();
  const item = page.locator(".list li").first();
  await expect(item).toContainText(`${teams[0].team.shortName} – ${teams[1].team.shortName}`);
  // The time is Ulaanbaatar time, although this browser is in New York
  await expect(item).toContainText("14:00");

  await item.getByRole("button", { name: "Засах" }).click();
  await dialog(page).getByLabel("Цаг").fill("16:30");
  await dialog(page).getByLabel("Байршил").fill("Өөр танхим");
  await dialog(page).getByRole("button", { name: "Хадгалах" }).click();
  await expect(item).toContainText("16:30, Өөр танхим");

  await item.getByRole("button", { name: "Эцсийн оноо" }).click();
  await dialog(page).getByLabel(teams[0].team.name).fill("17");
  await expect(dialog(page).getByLabel(teams[1].team.name)).toHaveValue("8");
  await dialog(page).getByRole("button", { name: "Хадгалах" }).click();
  await expect(item).toContainText("17:8");
  await item.getByRole("button", { name: "Оноо засах" }).click();
  // Corrected by someone else while this dialog was open
  const [m] = await call<Meeting[]>("GET", `/altan/seasons/${season.id}/meetings`);
  await call("POST", `/altan/meetings/${m.id}/score`, { homeScore: 20, awayScore: 5, seenNo: m.resultNo });
  await dialog(page).getByLabel(teams[0].team.name).fill("16");
  await dialog(page).getByRole("button", { name: "Хадгалах" }).click();
  await expect(dialog(page)).toContainText("өөрчлөгдсөн");
  await dialog(page).getByRole("button", { name: "Болих" }).click();
  expect((await meeting(m.id)).homeScore).toBe(20);

  await makeMeeting({ live: false, round: 2, made: { season, teams } });
  await page.reload();
  const second = page.getByRole("region", { name: "2-р тойрог" });
  await second.getByRole("button", { name: "Цуцлах" }).click();
  await dialog(page).getByRole("button", { name: "Уулзалтыг цуцлах" }).click();
  await expect(second).toContainText("Цуцалсан");
  await expectNoSideScroll(page);
});
