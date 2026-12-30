"use client";

import { ArrowDown } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { Arena, RoundList, usePhotos, useShownMatch } from "@/components/arena";
import { Avatar } from "@/components/avatar";
import { useConfirm } from "@/components/confirm";
import { DrawEditor, Pairs } from "@/components/draw";
import { SelectField } from "@/components/fields";
import { PageView } from "@/components/page";
import { Empty, ErrorState, Loading } from "@/components/states";
import { UnsentPanel } from "@/components/unsent-panel";
import { api } from "@/lib/api";
import { usePoll, useQueryState } from "@/lib/hooks";
import type { Page, Progress, Tournament } from "@/lib/types";
import { useUnsent } from "@/lib/unsent";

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
  const unsent = useUnsent("match").filter((u) => u.matchId !== sending);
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
                kind="match"
                name={t.name}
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
