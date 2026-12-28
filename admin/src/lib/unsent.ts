"use client";

import { useMemo } from "react";
import { api, ApiError } from "./api";
import { readLocal, useLocal, writeLocal } from "./storage";
import type { Match, MatchCheck } from "./types";

// A result is saved here BEFORE it is sent and removed when the server answers, so a lost
// connection or a page reload never loses it. It is never sent again automatically.
const KEY = "buh-admin-unsent";

type Side = { id: number; name: string };
export type Unsent = {
  matchId: number;
  tournament: string;
  round: number;
  red: Side;
  blue: Side;
  winnerId: number;
  undoNo: number;
  // Set when the saved result can no longer be sent: what happened meanwhile
  outcome?: string;
};

function parse(raw: string | null): Unsent[] {
  try {
    const list = JSON.parse(raw || "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}
const write = (list: Unsent[]) => writeLocal(KEY, list.length ? JSON.stringify(list) : null);

export const putUnsent = (u: Unsent) => write([...parse(readLocal(KEY)).filter((x) => x.matchId !== u.matchId), u]);
export const dropUnsent = (matchId: number) => write(parse(readLocal(KEY)).filter((x) => x.matchId !== matchId));

export function useUnsent(): Unsent[] {
  const raw = useLocal(KEY);
  return useMemo(() => parse(raw), [raw]);
}

export const toUnsent = (m: Match, winnerId: number, tournament: string): Unsent => ({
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
export const postResult = (u: Unsent) =>
  api(`/matches/${u.matchId}/result`, { method: "POST", body: { winnerId: u.winnerId, redId: u.red.id, blueId: u.blue.id, undoNo: u.undoNo } });

// What happened to the match since the tap. null: nothing, the result can still be sent.
export function whatHappened(u: Unsent, { match, tournament, resultBy }: MatchCheck): string | null {
  const mine = `Таны сонголт (${winnerName(u)}) илгээгдээгүй.`;
  if (match.red.id !== u.red.id || match.blue?.id !== u.blue.id) {
    return `Хос өөрчлөгдсөн: одоо ${match.red.name} – ${match.blue?.name ?? "чөлөөтэй"}. ${mine}`;
  }
  if (match.status === "done") {
    const winner = match.winnerId === match.red.id ? match.red.name : match.blue!.name;
    const by = resultBy ? ` (${resultBy})` : "";
    return match.winnerId === u.winnerId ? `Дүн аль хэдийн орсон байна: ${winner} ялсан${by}.` : `Өөр дүн орсон байна: ${winner} ялсан${by}. ${mine}`;
  }
  if (tournament.status !== "live") return `Тэмцээн явагдахаа больсон. ${mine}`;
  if (match.undoNo !== u.undoNo) return `Энэ барилдааны дүн орж, дараа нь буцаагдсан байна. ${mine}`;
  if (!tournament.roundConfirmed) return `Давааны оноолтыг засаж байна. ${mine}`;
  return null;
}

// Loads the match again. Throws when the server still cannot be reached.
export async function checkUnsent(u: Unsent): Promise<"ready" | "dropped"> {
  let outcome: string | null;
  try {
    outcome = whatHappened(u, await api<MatchCheck>(`/matches/${u.matchId}`));
  } catch (e) {
    if (!(e instanceof ApiError) || e.status !== 404) throw e;
    outcome = `Оноолт өөрчлөгдөж, энэ барилдаан байхгүй болсон. Таны сонголт (${winnerName(u)}) илгээгдээгүй.`;
  }
  if (!outcome) return "ready";
  putUnsent({ ...u, outcome });
  return "dropped";
}
