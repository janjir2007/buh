"use client";

import { Repeat } from "lucide-react";
import { useRef, useState } from "react";
import { Arena, RoundList, usePhotos, useShownMatch } from "@/components/arena";
import { Avatar } from "@/components/avatar";
import { useConfirm } from "@/components/confirm";
import { SelectField } from "@/components/fields";
import { FormError, Modal } from "@/components/modal";
import { Empty, ErrorState, Loading } from "@/components/states";
import { api } from "@/lib/api";
import { useAdmin } from "@/lib/auth";
import { boutMatch, longDate, stageOf, versus } from "@/lib/format";
import { errorText, useBusy, usePoll, useQueryState } from "@/lib/hooks";
import { toast } from "@/lib/toast";
import type { Bout, Meeting, MeetingDetail, Member, Season } from "@/lib/types";
import { Tile } from "./parts";

type Props = { season: Season; blocked: number[]; onSending: (id: number | null) => void };

export function MeetingResults({ season, blocked, onSending }: Props) {
  const q = useQueryState();
  const list = usePoll<Meeting[]>(`/altan/seasons/${season.id}/meetings`, 15_000);
  const all = list.data ?? [];
  const open = [...all.filter((m) => m.status === "live"), ...all.filter((m) => m.status === "scheduled")];
  // Pinned: another meeting starting (or this one finishing) never switches the page under staff
  const [pinned, setPinned] = useState<number | null>(null);
  const id = Number(q.get("m")) || pinned || open[0]?.id;
  if (id && id !== pinned) setPinned(id);
  const data = usePoll<MeetingDetail>(id ? `/altan/meetings/${id}` : null);
  const m = data.data;

  if (!id) {
    if (list.error) return <ErrorState message={list.error} onRetry={() => void list.refresh()} />;
    if (!list.data) return <Loading />;
    return (
      <Empty title="Товлосон уулзалт алга">
        <button type="button" className="btn" onClick={() => q.set({ tab: "meetings" })}>
          Уулзалтууд руу очих
        </button>
      </Empty>
    );
  }
  const shown = all.find((x) => x.id === id);
  const options = [...open, ...(shown && !open.includes(shown) ? [shown] : [])];
  return (
    <>
      {options.length > 1 && (
        <div className="quiet">
          <SelectField
            label="Уулзалт"
            value={String(id)}
            onChange={(v) => q.set({ m: v })}
            options={options.map((x) => [String(x.id), `${x.status === "live" ? "Одоо: " : ""}${versus(x)}, ${stageOf(x)}, ${longDate(x.date)}`])}
          />
        </div>
      )}
      {m && data.error && (
        <div className="offline" role="alert" style={{ marginTop: 18 }}>
          {data.error} Доорх мэдээлэл хуучирсан байж болно.
        </div>
      )}
      {!m ? (
        data.error ? <ErrorState message={data.error} onRetry={() => void data.refresh()} /> : <Loading />
      ) : (
        <>
          <Score m={m} />
          {m.status === "scheduled" ? (
            <Lineup key={`${m.id}:${m.bouts[0]?.id}`} m={m} refresh={data.refresh} />
          ) : m.status === "live" ? (
            <Board key={m.id} m={m} refresh={data.refresh} blocked={blocked} onSending={onSending} />
          ) : (
            <Finished m={m} refresh={data.refresh} />
          )}
        </>
      )}
    </>
  );
}

function Score({ m }: { m: MeetingDetail }) {
  const winner = m.winnerTeamId === m.home.id ? m.home : m.winnerTeamId === m.away.id ? m.away : null;
  const played = m.status === "live" || m.status === "done";
  return (
    <section className="score" aria-label="Оноо">
      <div className="score-team">
        <Tile team={m.home} size={48} />
        <strong>{m.home.shortName}</strong>
      </div>
      <div className="score-mid">
        <strong aria-live="polite" aria-label={`${m.home.name} ${m.homeScore}, ${m.away.name} ${m.awayScore}`}>
          {played ? `${m.homeScore} : ${m.awayScore}` : m.time}
        </strong>
        <span>
          {!played
            ? `${stageOf(m)}, ${longDate(m.date)}`
            : winner
              ? `${winner.shortName} хожлоо${m.status === "live" && !m.allDone ? ". Үлдсэн барилдаан үргэлжилнэ" : ""}`
              : `Түрүүлж ${m.season.winningScore} давсан баг хожно`}
        </span>
      </div>
      <div className="score-team away">
        <strong>{m.away.shortName}</strong>
        <Tile team={m.away} size={48} />
      </div>
    </section>
  );
}

// ---- Before the start: who wrestles ----
function Lineup({ m, refresh }: { m: MeetingDetail; refresh: () => Promise<void> }) {
  const size = m.season.lineupSize;
  const saved = (side: "home" | "away") => m.bouts.filter((b) => b.round === 1).map((b) => b[side].id);
  const [home, setHome] = useState(() => saved("home"));
  const [away, setAway] = useState(() => saved("away"));
  const [error, setError] = useState<string | null>(null);
  const [dialog, confirm] = useConfirm();
  const { busy, run } = useBusy();
  const changed = home.join() !== saved("home").join() || away.join() !== saved("away").join();
  const full = home.length === size && away.length === size;

  const save = () =>
    run(async () => {
      setError(null);
      try {
        await api(`/altan/meetings/${m.id}/lineup`, { method: "PUT", body: { home, away } });
        toast("Бүрэлдэхүүн хадгалагдлаа.");
      } catch (e) {
        setError(errorText(e));
      }
      await refresh();
    });
  const start = () =>
    confirm({
      title: "Уулзалтыг эхлүүлэх үү?",
      confirmLabel: "Эхлүүлэх",
      message: (
        <>
          <p>
            <strong>
              {m.home.name} – {m.away.name}
            </strong>
          </p>
          <p>Бүрэлдэхүүн үзэгчдэд харагдана. Үүний дараа бөхийг зөвхөн дараагийн даваанаас солино.</p>
        </>
      ),
      action: async () => {
        try {
          await api(`/altan/meetings/${m.id}/start`, { method: "POST" });
        } finally {
          await refresh();
        }
      },
      success: "Уулзалт эхэллээ.",
    });
  return (
    <section className="section">
      <div className="section-head">
        <h2>Баг бүрээс {size} бөх сонгоно уу</h2>
        <div className="actions">
          <button type="button" className={`btn ${m.hasLineup && !changed ? "soft" : ""}`} onClick={save} disabled={!full || !changed || busy}>
            Бүрэлдэхүүн хадгалах
          </button>
          <button type="button" className="btn red" onClick={start} disabled={!m.hasLineup || changed || busy || m.season.status !== "live"}>
            Уулзалтыг эхлүүлэх
          </button>
        </div>
      </div>
      <p className="muted">Дарсан дарааллаар дугаарлагдана. Эхлэх хүртэл үзэгчдэд харагдахгүй.</p>
      {m.season.status === "draft" && <p className="hint">Улирал эхлээгүй тул уулзалтыг эхлүүлэх боломжгүй.</p>}
      <FormError message={error} />
      <div className="lineups">
        <Squad title={m.home.shortName} squad={m.homeSquad} picked={home} size={size} onChange={setHome} />
        <Squad title={m.away.shortName} squad={m.awaySquad} picked={away} size={size} onChange={setAway} />
      </div>
      {dialog}
    </section>
  );
}

function Squad({ title, squad, picked, size, onChange }: { title: string; squad: Member[]; picked: number[]; size: number; onChange: (ids: number[]) => void }) {
  return (
    <div role="group" aria-label={title}>
      <div className="section-head">
        <h2>{title}</h2>
        <span className="muted" aria-live="polite">
          {picked.length} / {size}
        </span>
      </div>
      <ul className="rows">
        {squad.map((w) => {
          const at = picked.indexOf(w.id);
          return (
            <li key={w.id}>
              <button type="button" aria-pressed={at >= 0} disabled={at < 0 && picked.length >= size} onClick={() => onChange(at < 0 ? [...picked, w.id] : picked.filter((x) => x !== w.id))}>
                <span className="pick-no">{at >= 0 ? at + 1 : ""}</span>
                <Avatar photo={w.photo} size={48} />
                <span className="names">
                  <span>{w.name}</span>
                  <span className="lost">{w.title.name}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {!squad.length && <Empty title="Багт бөх алга" />}
    </div>
  );
}

// ---- Live ----
type BoardProps = { m: MeetingDetail; refresh: () => Promise<void> } & Pick<Props, "blocked" | "onSending">;

function Board({ m, refresh, blocked, onSending }: BoardProps) {
  const round = m.boutRound ?? 1;
  const matches = m.bouts.filter((b) => b.round === round).map(boutMatch);
  const shown = useShownMatch(matches, blocked);
  usePhotos(m.bouts.map(boutMatch));
  const [query, setQuery] = useState("");
  const [substituting, setSubstituting] = useState(false);
  const [dialog, confirm] = useConfirm();
  const cardRef = useRef<HTMLElement>(null);
  const pick = (id: number) => {
    shown.startRest();
    shown.choose(id);
    cardRef.current?.scrollIntoView({ block: "nearest" });
  };
  const last = m.lastResult;
  const lastWinner = last && (last.winnerId === last.home.id ? last.home : last.away);
  const undo = (b: Bout) =>
    confirm({
      title: `${b.round}-р давааны дүнг буцаах уу?`,
      confirmLabel: "Дүнг буцаах",
      danger: true,
      message: (
        <>
          <p>
            Барилдаан:{" "}
            <strong>
              {b.home.name} – {b.away.name}
            </strong>
          </p>
          <p>
            Орсон дүн: <strong>{lastWinner!.name}</strong> ялсан
          </p>
          <p>Барилдаан дахин явагдаж байгаа төлөвт орно.</p>
        </>
      ),
      action: async () => {
        try {
          await api(`/altan/bouts/${b.id}/undo`, { method: "POST" });
        } finally {
          await refresh();
        }
      },
      success: "Дүнг буцаалаа.",
    });
  const finish = () =>
    confirm({
      title: "Уулзалтыг дуусгах уу?",
      confirmLabel: "Уулзалтыг дуусгах",
      danger: true,
      message: (
        <>
          <p>
            <strong>
              {m.home.shortName} {m.homeScore} : {m.awayScore} {m.away.shortName}
            </strong>
          </p>
          <p>Багуудын байр шинэчлэгдэнэ. Үүний дараа зөвхөн эзэмшигч дахин нээнэ.</p>
        </>
      ),
      action: async () => {
        try {
          await api(`/altan/meetings/${m.id}/finish`, { method: "POST" });
        } finally {
          await refresh();
        }
      },
      success: "Уулзалт дууслаа.",
    });

  return (
    <>
      <div className="cols">
        <section className="wide" ref={cardRef}>
          {m.allDone ? (
            <div className="gold-box">
              <strong>Бүх барилдаан дууслаа</strong>
              <div>Дүнгээ шалгаад уулзалтыг дуусгана уу.</div>
              <button type="button" className="btn red big" onClick={finish}>
                Уулзалтыг дуусгах
              </button>
            </div>
          ) : (
            shown.m && (
              <Arena
                kind="bout"
                name={`Алтан цом, ${versus(m)}`}
                teams={[m.home.shortName, m.away.shortName]}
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
          {m.canUndo && last && lastWinner && (
            <div className="undo">
              <span aria-live="polite">
                Ялсан: <strong>{lastWinner.name}</strong>
              </span>
              <button type="button" className="btn gold" onClick={() => undo(last)}>
                Буцаах
              </button>
            </div>
          )}
          {m.substituteRound && (
            <button type="button" className="btn soft to-sub" onClick={() => setSubstituting(true)}>
              <Repeat size={20} aria-hidden /> Бөх солих
            </button>
          )}
        </section>
        <div className="side">
          <p className="round-now">
            {round}-р даваа, нийт {m.season.lineupSize}
          </p>
          <RoundList key={round} matches={matches} blocked={blocked} shown={m.allDone ? undefined : shown.m?.id} onPick={pick} query={query} onQuery={setQuery} />
        </div>
      </div>
      {substituting && m.substituteRound && <Substitute m={m} round={m.substituteRound} refresh={refresh} onClose={() => setSubstituting(false)} />}
      {dialog}
    </>
  );
}

function Substitute({ m, round: now, refresh, onClose }: { m: MeetingDetail; round: number; refresh: () => Promise<void>; onClose: () => void }) {
  // The round staff saw when they opened this. If it has started meanwhile, the server says so.
  const [round] = useState(now);
  const [side, setSide] = useState<"home" | "away">("home");
  const [outId, setOut] = useState("");
  const [inId, setIn] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useBusy();
  const playing = m.bouts.filter((b) => b.round === round).map((b) => b[side]);
  const resting = m[`${side}Squad`].filter((w) => !playing.some((p) => p.id === w.id));
  const choose = (v: string) => {
    setSide(v as "home" | "away");
    setOut("");
    setIn("");
  };
  const submit = () =>
    run(async () => {
      if (!outId || !inId) return setError("Гарах, орох бөхөө сонгоно уу.");
      try {
        await api(`/altan/meetings/${m.id}/substitute`, { method: "POST", body: { side, outId: Number(outId), inId: Number(inId), round } });
        toast(`${round}-р даваанаас солигдоно.`);
        onClose();
      } catch (e) {
        setError(errorText(e));
      }
      await refresh();
    });
  const options = (list: { id: number; name: string }[]): [string, string][] => [["", "Сонгоно уу"], ...list.map((w): [string, string] => [String(w.id), w.name])];
  return (
    <Modal
      title="Бөх солих"
      onClose={onClose}
      busy={busy}
      onSubmit={submit}
      footer={
        <>
          <button type="button" className="btn soft" onClick={onClose} disabled={busy}>
            Болих
          </button>
          <button type="submit" className="btn red" disabled={busy}>
            Солих
          </button>
        </>
      }
    >
      <p>
        <strong>{round}-р даваанаас</strong> эхлэн солигдоно. Дууссан барилдаан өөрчлөгдөхгүй.
      </p>
      <SelectField
        label="Баг"
        value={side}
        onChange={choose}
        options={[
          ["home", m.home.name],
          ["away", m.away.name],
        ]}
      />
      <SelectField label="Гарах бөх" value={outId} onChange={setOut} options={options(playing)} />
      <SelectField label="Орох бөх" value={inId} onChange={setIn} options={options(resting)} />
      <FormError message={error} />
    </Modal>
  );
}

// ---- After ----
function Finished({ m, refresh }: { m: MeetingDetail; refresh: () => Promise<void> }) {
  const owner = useAdmin().role === "owner";
  const [dialog, confirm] = useConfirm();
  return (
    <Empty title={m.status === "cancelled" ? "Энэ уулзалтыг цуцалсан" : "Уулзалт дууссан"}>
      {m.status === "done" && m.season.status === "live" && owner && (
        <button type="button" className="btn soft" onClick={() => confirm(reopenDialog(m, refresh))}>
          Дахин нээх
        </button>
      )}
      {dialog}
    </Empty>
  );
}

export const reopenDialog = (m: Meeting, after?: () => Promise<void>) => ({
  title: "Уулзалтыг дахин нээх үү?",
  confirmLabel: "Дахин нээх",
  danger: true,
  message: (
    <>
      <p>
        <strong>
          {m.home.shortName} {m.homeScore} : {m.awayScore} {m.away.shortName}
        </strong>
      </p>
      <p>Дахин дуусгах хүртэл энэ уулзалт багуудын байранд тооцогдохгүй.{m.resultOnly && " Оруулсан оноо арилж, уулзалт товлосон төлөвт буцна."}</p>
    </>
  ),
  action: async () => {
    await api(`/altan/meetings/${m.id}/reopen`, { method: "POST" });
    await after?.();
  },
  success: "Уулзалт дахин нээгдлээ.",
});
