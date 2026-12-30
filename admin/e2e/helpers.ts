import { expect, type Page } from "@playwright/test";
import type { Match, Meeting, MeetingDetail, Progress, Season, SeasonTeam } from "../src/lib/types";

export const API = process.env.E2E_API!;
export const OWNER = { username: "e2e-owner", password: () => process.env.E2E_OWNER_PASSWORD! };
export const STAFF = { username: "e2e-staff", password: () => process.env.E2E_STAFF_PASSWORD! };

const tokens = new Map<string, Promise<string>>();
export function tokenOf(who = OWNER) {
  if (!tokens.has(who.username)) {
    tokens.set(
      who.username,
      fetch(`${API}/api/admin/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: who.username, password: who.password() }) }).then(async (r) => (await r.json()).token),
    );
  }
  return tokens.get(who.username)!;
}

// Direct API calls (Node side) to set up data, or to act as another staff member
export async function call<T = unknown>(method: string, path: string, body?: unknown, who = OWNER): Promise<T> {
  const res = await fetch(`${API}/api/admin${path}`, {
    method,
    headers: { Authorization: `Bearer ${await tokenOf(who)}`, ...(body !== undefined && { "Content-Type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json();
  expect(res.ok, `${method} ${path}: ${JSON.stringify(data)}`).toBe(true);
  return data as T;
}

export async function loginAs(page: Page, to: string, who = OWNER) {
  const token = await tokenOf(who);
  await page.addInitScript(([t]) => localStorage.setItem("buh-admin-token", t), [token]);
  await page.goto(to);
  await expect(page.locator(".sidebar")).toBeVisible();
}

let seq = 0;
export const uid = () => `${Date.now().toString(36).slice(-5)}${seq++}`;
export const day = (n: number) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

export const get = (id: number) => call<Progress>("GET", `/tournaments/${id}`);
export const matchesOf = async (id: number): Promise<Match[]> => {
  const t = await get(id);
  return t.rounds.find((r) => r.round === t.currentRound)!.matches;
};

export async function makeWrestlers(n: number, prefix = "Бөх") {
  const tag = uid();
  const made: { id: number; name: string }[] = [];
  while (made.length < n) {
    const from = made.length;
    made.push(...(await Promise.all(Array.from({ length: Math.min(64, n - from) }, (_, i) => call<{ id: number; name: string }>("POST", "/wrestlers", { name: `${prefix}${from + i + 1} ${tag}`, aimag: "Туршилт" })))));
  }
  return made;
}

// n wrestlers, registration closed; with live: drawn, confirmed and started
export async function makeTournament(n: number, { live = false, close = true } = {}) {
  const wrestlers = await makeWrestlers(n);
  const { id: ruleId } = (await call<{ id: number }[]>("GET", "/point-rules"))[0];
  const t = await call<{ id: number; name: string }>("POST", "/tournaments", { name: `Цом ${uid()}`, date: day(1), location: "Танхим", size: Math.max(64, n), pointRuleId: ruleId, publish: true });
  if (n) await call("POST", `/tournaments/${t.id}/entries`, { wrestlerIds: wrestlers.map((w) => w.id) });
  if (close || live) await call("POST", `/tournaments/${t.id}/close`);
  if (live) {
    const drawn = await call<Progress>("POST", `/tournaments/${t.id}/draw`);
    await call("POST", `/tournaments/${t.id}/start`, { drawKey: drawn.drawKey });
  }
  return { id: t.id, name: t.name, wrestlers };
}

export const result = (m: Match, winnerId = m.red.id, who = OWNER) => call("POST", `/matches/${m.id}/result`, { winnerId }, who);

// Playing a whole round through the API
export async function playRound(id: number, except = 0) {
  const open = (await matchesOf(id)).filter((m) => m.status !== "done");
  for (const m of open.slice(0, open.length - except)) await result(m);
}

export async function expectNoSideScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
}
export const win = (page: Page, name: string) => page.getByRole("button", { name: `${name}: Энэ ялсан` });
export const search = (page: Page) => page.getByRole("searchbox", { name: "Бөхийн нэрээр хайх" });
export const row = (page: Page, name: string) => page.locator(".rows").getByRole("button", { name });
export const dialog = (page: Page) => page.getByRole("dialog");

// ---- Алтан цом. Every name is made up. ----
// Only one season can be live: close the one an earlier test left behind
export async function closeSeason() {
  const live = (await call<Season[]>("GET", "/altan/seasons")).find((s) => s.status === "live");
  if (!live) return;
  for (const m of await call<Meeting[]>("GET", `/altan/seasons/${live.id}/meetings`)) if (["scheduled", "live"].includes(m.status)) await call("POST", `/altan/meetings/${m.id}/cancel`);
  await call("POST", `/altan/seasons/${live.id}/finish`);
}

export async function makeSeason(count = 2, { start = true } = {}) {
  await closeSeason();
  const tag = uid();
  const season = await call<Season>("POST", "/altan/seasons", { name: `Улирал ${tag}`, rounds: 7 });
  const teams: SeasonTeam[] = [];
  const colors = ["#0e5a75", "#7a1f3d", "#1b6547", "#80520f"];
  for (let i = 0; i < count; i++) {
    const entry = await call<SeasonTeam>("POST", `/altan/seasons/${season.id}/teams`, { name: `Багийн урт нэр ${i + 1} ${tag}`, shortName: `Баг${i + 1} ${tag}`, letters: "АБВГ".slice(i, i + 1) + "Б", color: colors[i % 4] });
    const people = await makeWrestlers(8, `Т${i + 1}.Бөх`);
    teams.push(await call<SeasonTeam>("PUT", `/altan/entries/${entry.id}/members`, { wrestlerIds: people.map((w) => w.id), captainId: people[0].id }));
  }
  if (start) await call("POST", `/altan/seasons/${season.id}/start`);
  return { season, teams };
}

export const meeting = (id: number) => call<MeetingDetail>("GET", `/altan/meetings/${id}`);
export async function makeMeeting({ live = true, date = day(0), round = 1, made }: { live?: boolean; date?: string; round?: number; made?: Awaited<ReturnType<typeof makeSeason>> } = {}) {
  const { season, teams } = made ?? (await makeSeason());
  const [home, away] = teams;
  const m = await call<MeetingDetail>("POST", `/altan/seasons/${season.id}/meetings`, { stage: "league", round, homeId: home.id, awayId: away.id, date, time: "00:00", location: "Танхим" });
  if (live) {
    const five = (t: SeasonTeam) => t.members.slice(0, 5).map((w) => w.id);
    await call("PUT", `/altan/meetings/${m.id}/lineup`, { home: five(home), away: five(away) });
    await call("POST", `/altan/meetings/${m.id}/start`);
  }
  return { season, home, away, id: m.id };
}
// The first n open bouts, through the API. The home side wins unless told otherwise.
export async function playBouts(id: number, n: number, side: "home" | "away" = "home") {
  for (const b of (await meeting(id)).bouts.filter((x) => x.status !== "done").slice(0, n)) await call("POST", `/altan/bouts/${b.id}/result`, { winnerId: b[side].id });
}
