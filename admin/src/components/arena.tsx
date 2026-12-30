"use client";

import { Check, ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/avatar";
import { SearchBox } from "@/components/fields";
import { FormError } from "@/components/modal";
import { Empty, Pill } from "@/components/states";
import { api, ApiError } from "@/lib/api";
import { photoSrc } from "@/lib/format";
import { errorText, useBusy } from "@/lib/hooks";
import { toast } from "@/lib/toast";
import type { Card, Match } from "@/lib/types";
import { checkUnsent, dropUnsent, postResult, putUnsent, RESULT_PATH, toUnsent, type UnsentKind } from "@/lib/unsent";

// Entering results live in the hall. Shared by tournaments and Алтан цом: the same taps, the same unsent rules.
const TAP_REST = 1000;

// Which match is on screen. It stays until it is done, whatever others do meanwhile.
export function useShownMatch(matches: Match[], blocked: number[]) {
  const open = matches.filter((m) => m.status !== "done");
  const free = open.filter((m) => !blocked.includes(m.id));
  const [chosen, choose] = useState<number | null>(null);
  // Not 0: the winner buttons rest for a second
  const [rest, setRest] = useState(0);
  // A match with an unsent result waits in its own panel; the other mats go on
  const m = free.find((x) => x.id === chosen) ?? free.find((x) => x.status === "live") ?? free[0] ?? open[0];
  if (m && m.id !== chosen) {
    choose(m.id);
    // Another pair appeared under the finger: rest before it can be tapped
    if (chosen !== null) setRest(rest + 1);
  }
  useEffect(() => {
    if (!rest) return;
    const timer = setTimeout(() => setRest(0), TAP_REST);
    return () => clearTimeout(timer);
  }, [rest]);
  return { m, choose, resting: rest > 0, startRest: () => setRest((n) => n + 1) };
}

// Load the photos of the coming matches early: they must be there when the connection drops.
// Not the whole round: with 1024 wrestlers that would hold up everything else.
const PHOTOS_AHEAD = 32;
export function usePhotos(matches: Match[]) {
  const kept = useRef(new Map<string, HTMLImageElement>());
  useEffect(() => {
    const coming = [...matches.filter((m) => m.status === "live"), ...matches.filter((m) => m.status === "pending")].slice(0, PHOTOS_AHEAD);
    for (const c of coming.flatMap((m) => [m.red, m.blue])) {
      const src = photoSrc(c?.photo);
      if (!src || kept.current.has(src)) continue;
      const img = new Image();
      img.onerror = () => kept.current.delete(src);
      img.src = src;
      kept.current.set(src, img);
    }
  }, [matches]);
}

type ArenaProps = {
  kind: UnsentKind;
  // The tournament, or the two teams
  name: string;
  m: Match;
  total: number;
  waiting: boolean;
  resting: boolean;
  startRest: () => void;
  onWin: () => void;
  refresh: () => Promise<void>;
  onSending: (id: number | null) => void;
  // Team names above the two wrestlers
  teams?: [string, string];
};

export function Arena({ kind, name, m, total, waiting, resting, startRest, onWin, refresh, onSending, teams }: ArenaProps) {
  const lastTap = useRef(0);
  const [failed, setFailed] = useState<{ id: number; text: string } | null>(null);
  const setError = (text: string | null) => setFailed(text ? { id: m.id, text } : null);
  const { busy, run } = useBusy();

  const win = (winner: Card, at: number) => {
    // One tap is enough; a second tap within a second is ignored, also on the next pair
    if (lastTap.current && at - lastTap.current < TAP_REST) return;
    lastTap.current = at;
    startRest();
    onWin();
    setError(null);
    void run(async () => {
      const item = toUnsent(kind, m, winner.id, name);
      onSending(m.id);
      putUnsent(item);
      try {
        await postResult(item);
        dropUnsent(item);
      } catch (e) {
        if (e instanceof ApiError && e.status === 409) {
          // Someone was faster, or the pair changed: say exactly what happened
          await checkUnsent(item).catch(() => {});
        } else if (e instanceof ApiError && !e.unknown && e.status !== 401) {
          dropUnsent(item);
          setError(errorText(e));
        }
        // No answer (or logged out): it stays saved and is shown as unsent
      }
      await refresh();
      onSending(null);
    });
  };

  const startMatch = () =>
    run(async () => {
      setError(null);
      try {
        await api(`${RESULT_PATH[kind]}/${m.id}/start`, { method: "POST" });
        toast("Барилдаан эхэллээ.");
      } catch (e) {
        setError(errorText(e));
      }
      await refresh();
    });

  const side = (c: Card, color: "red" | "blue", readyAt: string | null) => (
    <div className="fighter">
      {teams && <span className="fighter-team">{teams[color === "red" ? 0 : 1]}</span>}
      <Avatar photo={c.photo} size={teams ? 110 : 150} ring={color} />
      <strong>{c.name}</strong>
      <span className="muted">{c.title.name}</span>
      {/* Алтан цом has no "Ирсэн", and needs the room for the score */}
      {!teams && <span className="arrived">{readyAt && <span className="arrived-tag">Ирсэн</span>}</span>}
      <button type="button" className={`win ${color} ${resting || busy ? "resting" : ""}`} disabled={resting || busy || waiting} onClick={(e) => win(c, e.timeStamp)} aria-label={`${c.name}: Энэ ялсан`}>
        Энэ ялсан
      </button>
    </div>
  );

  return (
    <div className={`arena${teams ? " compact" : ""}`}>
      <div className="arena-head">
        <strong>Хэн ялсан бэ?</strong>
        <span className="muted">
          {m.position}-р барилдаан, нийт {total}
        </span>
        {m.status === "live" ? (
          <Pill tone="red">Одоо</Pill>
        ) : (
          <button type="button" className="btn soft" style={{ background: "#fff" }} onClick={startMatch} disabled={busy || waiting}>
            Эхлүүлэх
          </button>
        )}
      </div>
      <div className="fighters">
        {side(m.red, "red", m.redReadyAt)}
        {side(m.blue!, "blue", m.blueReadyAt)}
      </div>
      {waiting && <FormError message="Энэ барилдааны дүн илгээгдээгүй байна. Дээрх сануулгыг шийднэ үү." />}
      <FormError message={failed?.id === m.id ? failed.text : null} />
    </div>
  );
}

type RoundListProps = { matches: Match[]; blocked: number[]; shown?: number; onPick: (id: number) => void; query: string; onQuery: (q: string) => void };

// Live first, then next. Finished ones are folded away, unless the search finds them.
export function RoundList({ matches, blocked, shown, onPick, query, onQuery }: RoundListProps) {
  const [showDone, setShowDone] = useState(false);
  const text = query.toLocaleLowerCase("mn");
  const found = text ? matches.filter((m) => [m.red, m.blue].some((c) => c?.name.toLocaleLowerCase("mn").includes(text))) : matches;
  const by = (status: Match["status"]) => found.filter((m) => m.status === status);
  const done = by("done");
  const open = [...by("live"), ...by("pending")];

  const name = (m: Match, c: Card, readyAt: string | null) => {
    const won = m.winnerId === c.id;
    return (
      <span className={m.status === "done" ? (won ? "won" : "lost") : ""}>
        {c.name}
        {won && <Check size={18} strokeWidth={3} aria-label="ялсан" />}
        {m.status === "pending" && readyAt && <span className="arrived-tag">Ирсэн</span>}
      </span>
    );
  };
  const names = (m: Match) => (
    <span className="names">
      {name(m, m.red, m.redReadyAt)}
      {m.blue ? name(m, m.blue, m.blueReadyAt) : <span className="lost">Чөлөөтэй давсан</span>}
    </span>
  );
  return (
    <section className="side">
      <div className="list-head">
        <h2>Энэ даваа</h2>
        <SearchBox value={query} onChange={onQuery} label="Бөхийн нэрээр хайх" />
      </div>
      <div className="scroll">
        {found.length === 0 && <Empty title="Ийм нэртэй бөх энэ даваанд алга" />}
        <ul className="rows">
          {open.map((m) => (
            <li key={m.id}>
              <button type="button" aria-pressed={shown === m.id} disabled={blocked.includes(m.id)} onClick={() => onPick(m.id)}>
                {names(m)}
                {blocked.includes(m.id) ? <Pill>Илгээгдээгүй</Pill> : m.status === "live" ? <Pill tone="red">Одоо</Pill> : <Pill tone="gold">Дараа нь</Pill>}
              </button>
            </li>
          ))}
        </ul>
        {done.length > 0 && !text && (
          <button type="button" className="btn soft fold" aria-expanded={showDone} onClick={() => setShowDone(!showDone)}>
            Дууссан ({done.length}) <ChevronDown size={20} aria-hidden />
          </button>
        )}
        {(showDone || text) && (
          <ul className="rows">
            {done.map((m) => (
              <li key={m.id}>
                <div className="bout">
                  {names(m)}
                  <Pill>Дууссан</Pill>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
