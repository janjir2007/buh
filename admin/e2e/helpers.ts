import { expect, type Page } from "@playwright/test";
import type { Match, Progress } from "../src/lib/types";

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
