"use client";

import { useMemo } from "react";
import { api, ApiError } from "./api";
import { boutMatch } from "./format";
import { readLocal, useLocal, writeLocal } from "./storage";
import type { BoutCheck, Match, MatchCheck } from "./types";

// A result is saved here BEFORE it is sent and removed when the server answers, so a lost
// connection or a page reload never loses it. It is never sent again automatically.
// Matches and Алтан цом bouts are kept apart: their numbers overlap.
export type UnsentKind = "match" | "bout";
const KEYS: Record<UnsentKind, string> = { match: "buh-admin-unsent", bout: "buh-admin-unsent-bout" };
export const RESULT_PATH: Record<UnsentKind, string> = { match: "/matches", bout: "/altan/bouts" };

type Side = { id: number; name: string };
export type Unsent = {
  kind: UnsentKind;
  // The match or the bout
  matchId: number;
  // The tournament, or the two teams
  tournament: string;
  round: number;
  red: Side;
  blue: Side;
  winnerId: number;
  undoNo: number;
  // Set when the saved result can no longer be sent: what happened meanwhile
  outcome?: string;
};

function parse(kind: UnsentKind, raw: string | null): Unsent[] {
  try {
    const list = JSON.parse(raw || "[]");
    return Array.isArray(list) ? list.map((x) => ({ ...x, kind })) : [];
  } catch {
    return [];
  }
}
const others = (u: Unsent) => parse(u.kind, readLocal(KEYS[u.kind])).filter((x) => x.matchId !== u.matchId);
const write = (kind: UnsentKind, list: Unsent[]) => writeLocal(KEYS[kind], list.length ? JSON.stringify(list) : null);

export const putUnsent = (u: Unsent) => write(u.kind, [...others(u), u]);
export const dropUnsent = (u: Unsent) => write(u.kind, others(u));

export function useUnsent(kind: UnsentKind): Unsent[] {
  const raw = useLocal(KEYS[kind]);
  return useMemo(() => parse(kind, raw), [kind, raw]);
}

export const toUnsent = (kind: UnsentKind, m: Match, winnerId: number, tournament: string): Unsent => ({
  kind,
  matchId: m.id,
  tournament,
  round: m.round,
  red: { id: m.red.id, name: m.red.name },
  blue: { id: m.blue!.id, name: m.blue!.name },
  winnerId,
  undoNo: m.undoNo,
});

export const winnerName = (u: Unsent) => (u.winnerId === u.red.id ? u.red.name : u.blue.name);

// The server compares what the staff member saw with the match as it is now
export function postResult(u: Unsent) {
  const pair = u.kind === "match" ? { redId: u.red.id, blueId: u.blue.id } : { homeId: u.red.id, awayId: u.blue.id };
  return api(`${RESULT_PATH[u.kind]}/${u.matchId}/result`, { method: "POST", body: { winnerId: u.winnerId, ...pair, undoNo: u.undoNo } });
}

// The match as it is now. closed: why no result can be entered any more.
type Now = { match: Match; resultBy: string | null; closed: string | null };
async function load(u: Unsent): Promise<Now> {
  const path = `${RESULT_PATH[u.kind]}/${u.matchId}`;
  if (u.kind === "bout") {
    const { bout, meetingStatus, resultBy } = await api<BoutCheck>(path);
    return { match: boutMatch(bout), resultBy, closed: meetingStatus === "live" ? null : "Уулзалт явагдахаа больсон." };
  }
  const { match, tournament: t, resultBy } = await api<MatchCheck>(path);
  return { match, resultBy, closed: t.status !== "live" ? "Тэмцээн явагдахаа больсон." : t.roundConfirmed ? null : "Давааны оноолтыг засаж байна." };
}

// What happened to the match since the tap. null: nothing, the result can still be sent.
function whatHappened(u: Unsent, { match, resultBy, closed }: Now): string | null {
  const mine = `Таны сонголт (${winnerName(u)}) илгээгдээгүй.`;
  if (match.red.id !== u.red.id || match.blue?.id !== u.blue.id) {
    return `Хос өөрчлөгдсөн: одоо ${match.red.name} – ${match.blue?.name ?? "чөлөөтэй"}. ${mine}`;
  }
  if (match.status === "done") {
    const winner = match.winnerId === match.red.id ? match.red.name : match.blue!.name;
    const by = resultBy ? ` (${resultBy})` : "";
    return match.winnerId === u.winnerId ? `Дүн аль хэдийн орсон байна: ${winner} ялсан${by}.` : `Өөр дүн орсон байна: ${winner} ялсан${by}. ${mine}`;
  }
  if (match.undoNo !== u.undoNo) return `Энэ барилдааны дүн орж, дараа нь буцаагдсан байна. ${mine}`;
  return closed && `${closed} ${mine}`;
}

// Loads the match again. Throws when the server still cannot be reached.
export async function checkUnsent(u: Unsent): Promise<"ready" | "dropped"> {
  let outcome: string | null;
  try {
    outcome = whatHappened(u, await load(u));
  } catch (e) {
    if (!(e instanceof ApiError) || e.status !== 404) throw e;
    outcome = `${u.kind === "match" ? "Оноолт" : "Бүрэлдэхүүн"} өөрчлөгдөж, энэ барилдаан байхгүй болсон. Таны сонголт (${winnerName(u)}) илгээгдээгүй.`;
  }
  if (!outcome) return "ready";
  putUnsent({ ...u, outcome });
  return "dropped";
}
