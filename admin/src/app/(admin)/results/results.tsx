"use client";

import { ArrowDown, Check, ChevronDown } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/avatar";
import { useConfirm } from "@/components/confirm";
import { DrawEditor, Pairs } from "@/components/draw";
import { SearchBox, SelectField } from "@/components/fields";
import { FormError } from "@/components/modal";
import { PageView } from "@/components/page";
import { Empty, ErrorState, Loading, Pill } from "@/components/states";
import { api, ApiError } from "@/lib/api";
import { photoSrc } from "@/lib/format";
import { errorText, useBusy, usePoll, useQueryState } from "@/lib/hooks";
import { toast } from "@/lib/toast";
import type { Card, Match, Page, Progress, Tournament } from "@/lib/types";
import { checkUnsent, dropUnsent, postResult, putUnsent, toUnsent, useUnsent } from "@/lib/unsent";
import { UnsentPanel } from "./unsent-panel";

const TAP_REST = 1000;

export function Results() {
  const q = useQueryState();
  const list = usePoll<Page<Tournament>>("/tournaments?status=live&limit=50", 15_000);
  const live = list.data?.items ?? [];
  // Pinned: another tournament starting (or this one finishing) never switches the page under staff
  const [pinned, setPinned] = useState<number | null>(null);
  const id = Number(q.get("t")) || pinned || live[0]?.id;
  if (id && id !== pinned) setPinned(id);
  // Results being sent right now are not "unsent" yet
  const [sending, setSending] = useState<number | null>(null);
  const unsent = useUnsent().filter((u) => u.matchId !== sending);
  const data = usePoll<Progress>(id ? `/tournaments/${id}?round=current` : null);
  const t = data.data;

  return (
    <PageView title="Дүн оруулах" subtitle={t ? `${t.name}, ${t.currentRound}-р даваа` : undefined}>
      {live.length > 1 && id && (
        <SelectField label="Тэмцээн" value={String(id)} onChange={(v) => q.set({ t: v })} options={(live.some((x) => x.id === id) || !t ? live : [t, ...live]).map((x) => [String(x.id), x.name])} />
      )}
      <div style={{ marginTop: 20 }}>
        {t && data.error && (
          <div className="offline" role="alert">
            {data.error} Доорх мэдээлэл хуучирсан байж болно.
          </div>
        )}
        {unsent.map((u) => (
          <UnsentPanel key={u.matchId} item={u} onDone={data.refresh} />
        ))}
        {t ? (
          <Board key={t.id} t={t} refresh={data.refresh} onSending={setSending} blocked={unsent.filter((u) => !u.outcome).map((u) => u.matchId)} />
        ) : data.error || list.error ? (
          <ErrorState message={(data.error || list.error)!} onRetry={() => void (id ? data.refresh() : list.refresh())} />
        ) : !list.data || id ? (
          <Loading />
        ) : (
          <Empty title="Одоо явагдаж байгаа тэмцээн алга">
            <Link className="btn" href="/tournaments">
              Тэмцээнүүд рүү очих
            </Link>
          </Empty>
        )}
      </div>
    </PageView>
  );
}

type BoardProps = { t: Progress; refresh: () => Promise<void>; onSending: (id: number | null) => void; blocked: number[] };

function Board({ t, refresh, onSending, blocked }: BoardProps) {
  const [dialog, confirm] = useConfirm();
  const matches = t.rounds[0]?.matches ?? [];
  const round = t.currentRound;
  const shown = useShownMatch(matches, blocked);
  usePhotos(matches);
  const [query, setQuery] = useState("");
  const cardRef = useRef<HTMLElement>(null);
  const listY = useRef(0);
  // On a tablet the list is below the card: bring the card up, and remember the place in the list.
  // The card arrives under the finger, so its buttons rest first.
  const pick = (id: number) => {
    listY.current = window.scrollY;
    shown.startRest();
    shown.choose(id);
    cardRef.current?.scrollIntoView({ block: "nearest" });
  };
  const backToList = () => {
    const top = cardRef.current!.getBoundingClientRect().bottom + window.scrollY;
    window.scrollTo(0, Math.max(listY.current, top));
  };

  if (t.status !== "live") {
    return (
      <Empty title={t.status === "finished" ? `${t.name} дууслаа` : "Энэ тэмцээн явагдаагүй байна"}>
        {t.champion && <div>Түрүүлсэн: {t.champion.name}</div>}
        <Link className="btn" href={`/tournaments/${t.id}`}>
          Тэмцээний хуудас
        </Link>
      </Empty>
    );
  }

  const last = t.lastResult;
  const lastWinner = last && (last.winnerId === last.red.id ? last.red : last.blue!);
  const undo = () =>
    last &&
    lastWinner &&
    confirm({
      title: `${last.round}-р давааны дүнг буцаах уу?`,
      confirmLabel: "Дүнг буцаах",
      danger: true,
      message: (
        <>
          <p>
            Барилдаан:{" "}
            <strong>
              {last.red.name} – {last.blue!.name}
            </strong>
          </p>
          <p>
            Орсон дүн: <strong>{lastWinner.name}</strong> ялсан
          </p>
          <p>
            {last.round < round
              ? `${round}-р давааны оноолт (${matches.length} хос) устаж, дүн дахин орсны дараа шинээр сугалагдана.`
              : "Барилдаан дахин явагдаж байгаа төлөвт орно."}
          </p>
        </>
      ),
      action: async () => {
        try {
          await api(`/matches/${last.id}/undo`, { method: "POST" });
        } finally {
          await refresh();
        }
      },
      success: "Дүнг буцаалаа.",
    });
  const undoBar = t.canUndo && last && lastWinner && (
    <div className="undo">
      <span aria-live="polite">
        Ялсан: <strong>{lastWinner.name}</strong>
      </span>
      <button type="button" className="btn gold" onClick={undo}>
        Буцаах
      </button>
    </div>
  );

  if (!t.roundConfirmed) {
    return (
      <>
        <div className="gold-box">
          <strong>{last && last.round < round ? `${last.round}-р даваа дууслаа` : `${round}-р давааны оноолтыг засаж байна`}</strong>
          <div>
            {last && last.round < round && `${matches.reduce((n, m) => n + (m.blue ? 2 : 1), 0)} бөх ${round}-р даваанд гарлаа. `}
            Батлах хүртэл оноолт үзэгч, бөхөд харагдахгүй.
          </div>
        </div>
        {undoBar}
        <section className="section">
          <div className="section-head">
            <h2>{round}-р давааны оноолт</h2>
            <button
              type="button"
              className="btn red"
              onClick={() =>
                confirm({
                  title: `${round}-р давааг эхлүүлэх үү?`,
                  wide: true,
                  confirmLabel: "Батлаад эхлүүлэх",
                  message: (
                    <>
                      <p>Энэ оноолт үзэгч, бөхчүүдэд харагдана.</p>
                      <Pairs matches={matches} />
                    </>
                  ),
                  action: async () => {
                    try {
                      await api(`/tournaments/${t.id}/confirm-round`, { method: "POST", body: { round, drawKey: t.drawKey } });
                    } finally {
                      await refresh();
                    }
                  },
                  success: `${round}-р даваа эхэллээ.`,
                })
              }
            >
              Батлаад эхлүүлэх
            </button>
          </div>
          <DrawEditor key={round} tournamentId={t.id} matches={matches} onChange={refresh} />
        </section>
        {dialog}
      </>
    );
  }

  return (
    <>
      <div className="cols board">
        <section className="wide" ref={cardRef}>
          {t.finalDone && lastWinner ? (
            <div className="gold-box">
              <Avatar photo={lastWinner.photo} size={150} />
              <strong>{lastWinner.name} түрүүллээ</strong>
              <div>Финалын барилдаан дууслаа.</div>
              <button
                type="button"
                className="btn red big"
                onClick={() =>
                  confirm({
                    title: "Тэмцээн дуусгах уу?",
                    danger: true,
                    confirmLabel: "Тэмцээн дуусгах",
                    message: (
                      <>
                        <p>
                          {t.name}: <strong>{lastWinner.name}</strong> түрүүлсэн.
                        </p>
                        <p>
                          <strong>Чансааны оноо одоо бичигдэнэ. Үүний дараа нэг ч дүнг буцаах, засах боломжгүй.</strong>
                        </p>
                        <p>Дүн буруу бол эхлээд &quot;Болих&quot;, дараа нь &quot;Буцаах&quot; дарна уу.</p>
                      </>
                    ),
                    action: async () => {
                      try {
                        await api(`/tournaments/${t.id}/finish`, { method: "POST" });
                      } finally {
                        await refresh();
                      }
                    },
                    success: "Тэмцээн дууслаа. Оноо бичигдлээ.",
                  })
                }
              >
                Тэмцээн дуусгах
              </button>
            </div>
          ) : (
            shown.m && (
              <Arena
                t={t}
                m={shown.m}
                total={matches.length}
                waiting={blocked.includes(shown.m.id)}
                resting={shown.resting}
                startRest={shown.startRest}
                onWin={() => setQuery("")}
                refresh={refresh}
                onSending={onSending}
              />
            )
          )}
          {undoBar}
          {matches.length > 8 && (
            <button type="button" className="btn soft to-list" onClick={backToList}>
              <ArrowDown size={20} aria-hidden /> Жагсаалт руу буцах
            </button>
          )}
          {!t.roundStarted && (
            <button
              type="button"
              className="btn soft"
              style={{ marginTop: 14 }}
              onClick={() =>
                confirm({
                  title: `${round}-р давааны оноолтыг засах уу?`,
                  wide: true,
                  confirmLabel: "Оноолтыг засах",
                  message: (
                    <>
                      <p>Дахин батлах хүртэл энэ оноолт үзэгч, бөхөд харагдахгүй, дүн орохгүй.</p>
                      <Pairs matches={matches} />
                    </>
                  ),
                  action: async () => {
                    try {
                      await api(`/tournaments/${t.id}/unconfirm-round`, { method: "POST" });
                    } finally {
                      await refresh();
                    }
                  },
                })
              }
            >
              Оноолтыг засах
            </button>
          )}
        </section>
        <RoundList key={round} matches={matches} blocked={blocked} shown={shown.m?.id} onPick={pick} query={query} onQuery={setQuery} />
      </div>
      {dialog}
    </>
  );
}

// Which match is on screen. It stays until it is done, whatever others do meanwhile.
function useShownMatch(matches: Match[], blocked: number[]) {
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
function usePhotos(matches: Match[]) {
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

type ArenaProps = Omit<BoardProps, "blocked"> & { m: Match; total: number; waiting: boolean; resting: boolean; startRest: () => void; onWin: () => void };

function Arena({ t, m, total, waiting, resting, startRest, onWin, refresh, onSending }: ArenaProps) {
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
      const item = toUnsent(m, winner.id, t.name);
      onSending(m.id);
      putUnsent(item);
      try {
        await postResult(item);
        dropUnsent(m.id);
      } catch (e) {
        if (e instanceof ApiError && e.status === 409) {
          // Someone was faster, or the pair changed: say exactly what happened
          await checkUnsent(item).catch(() => {});
        } else if (e instanceof ApiError && !e.unknown && e.status !== 401) {
          dropUnsent(m.id);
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
        await api(`/matches/${m.id}/start`, { method: "POST" });
        toast("Барилдаан эхэллээ.");
      } catch (e) {
        setError(errorText(e));
      }
      await refresh();
    });

  const side = (c: Card, color: "red" | "blue", readyAt: string | null) => (
    <div className="fighter">
      <Avatar photo={c.photo} size={150} ring={color} />
      <strong>{c.name}</strong>
      <span className="muted">{c.title.name}</span>
      <span className="arrived">{readyAt && <span className="arrived-tag">Ирсэн</span>}</span>
      <button type="button" className={`win ${color} ${resting || busy ? "resting" : ""}`} disabled={resting || busy || waiting} onClick={(e) => win(c, e.timeStamp)} aria-label={`${c.name}: Энэ ялсан`}>
        Энэ ялсан
      </button>
    </div>
  );

  return (
    <div className="arena">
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
function RoundList({ matches, blocked, shown, onPick, query, onQuery }: RoundListProps) {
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
