"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { useConfirm } from "@/components/confirm";
import { Field, SelectField } from "@/components/fields";
import { FormError, Modal } from "@/components/modal";
import { DataView, Empty, Pill } from "@/components/states";
import { api } from "@/lib/api";
import { useAdmin } from "@/lib/auth";
import { longDate, MEETING_STATUS, STAGE, stageOf, versus } from "@/lib/format";
import { errorText, invalidate, useBusy, useFetch, useQueryState } from "@/lib/hooks";
import { toast } from "@/lib/toast";
import type { Meeting, Season, SeasonDetail, SeasonTeam, Stage } from "@/lib/types";
import { reopenDialog } from "./meeting-results";
import { Tile } from "./parts";

type Editing = { type: "new" } | { type: "edit" | "score"; m: Meeting };

export function Meetings({ season }: { season: Season }) {
  const owner = useAdmin().role === "owner";
  const q = useQueryState();
  const load = useFetch<Meeting[]>(`/altan/seasons/${season.id}/meetings`);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [dialog, confirm] = useConfirm();
  const open = season.status !== "finished";
  const live = season.status === "live";

  const cancel = (m: Meeting) =>
    confirm({
      title: "Уулзалтыг цуцлах уу?",
      confirmLabel: "Уулзалтыг цуцлах",
      danger: true,
      message: `${versus(m)}, ${longDate(m.date)}. Цуцалсныг буцаах боломжгүй, шинээр нэмнэ.${m.status === "live" ? " Орсон дүнгүүд хүчингүй болно." : ""}`,
      action: () => api(`/altan/meetings/${m.id}/cancel`, { method: "POST" }),
      success: "Уулзалтыг цуцаллаа.",
    });

  return (
    <div className="cols">
      <section className="wide">
        <div className="section-head">
          <h2>Уулзалтууд</h2>
          {open && (
            <button type="button" className="btn" onClick={() => setEditing({ type: "new" })}>
              <Plus size={20} aria-hidden /> Уулзалт нэмэх
            </button>
          )}
        </div>
        <DataView load={load}>
          {(list) => {
            const groups = [...new Set(list.map(stageOf))]
              .map((name) => ({ name, items: list.filter((m) => stageOf(m) === name) }))
              .sort((a, b) => order(a.items[0]) - order(b.items[0]));
            return groups.length ? (
              groups.map((g) => (
                <section key={g.name} className="section" aria-label={g.name}>
                  <h2>{g.name}</h2>
                  <ul className="list">
                    {g.items.map((m) => (
                      <li key={m.id}>
                        <div className="info">
                          <strong>
                            {versus(m)}
                            {(m.status === "live" || m.status === "done") && `, ${m.homeScore}:${m.awayScore}`}
                          </strong>
                          <span>
                            {longDate(m.date)}, {m.time}, {m.location}
                          </span>
                        </div>
                        <Pill tone={MEETING_STATUS[m.status].tone}>{MEETING_STATUS[m.status].label}</Pill>
                        {open && m.status !== "cancelled" && (
                          <div className="row-actions">
                            {(m.status === "live" || (m.status === "scheduled" && live)) && (
                              <button type="button" className="btn soft" onClick={() => q.set({ tab: "results", m: m.id })}>
                                {m.status === "live" ? "Дүн оруулах" : "Бүрэлдэхүүн"}
                              </button>
                            )}
                            {live && (m.status === "scheduled" || m.resultOnly) && (
                              <button type="button" className="btn soft" onClick={() => setEditing({ type: "score", m })}>
                                {m.resultOnly ? "Оноо засах" : "Эцсийн оноо"}
                              </button>
                            )}
                            <button type="button" className="btn soft" onClick={() => setEditing({ type: "edit", m })}>
                              Засах
                            </button>
                            {m.status === "done"
                              ? owner &&
                                live && (
                                  <button type="button" className="btn soft" onClick={() => confirm(reopenDialog(m))}>
                                    Дахин нээх
                                  </button>
                                )
                              : (
                                  <button type="button" className="btn soft no" onClick={() => cancel(m)}>
                                    Цуцлах
                                  </button>
                                )}
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              ))
            ) : (
              <Empty title="Уулзалт хараахан алга" />
            );
          }}
        </DataView>
      </section>
      <Standings season={season} />
      {editing?.type === "score" && <ScoreModal m={editing.m} season={season} onClose={() => setEditing(null)} />}
      {editing && editing.type !== "score" && <MeetingModal season={season} m={editing.type === "edit" ? editing.m : undefined} onClose={() => setEditing(null)} />}
      {dialog}
    </div>
  );
}

const STAGES: Stage[] = ["league", "semifinal", "third", "final"];
const order = (m: Meeting) => STAGES.indexOf(m.stage) * 1000 + (m.round ?? 0);

function Standings({ season }: { season: Season }) {
  const load = useFetch<SeasonDetail>(`/altan/seasons/${season.id}`);
  return (
    <section className="side">
      <h2>Багуудын байр</h2>
      <DataView load={load}>
        {({ table }) =>
          table.length ? (
            <>
              <table className="standings">
                <thead>
                  <tr>
                    <th>Байр</th>
                    <th>Баг</th>
                    <th>Хожил</th>
                    <th>Хожигдол</th>
                    <th>Давсан</th>
                  </tr>
                </thead>
                <tbody>
                  {table.map((r) => (
                    <tr key={r.team.id} className={r.playoff ? "in" : ""}>
                      <td>{r.rank}</td>
                      <td>
                        <span className="team-name">
                          <Tile team={r.team} size={34} /> {r.team.shortName}
                        </span>
                      </td>
                      <td>{r.wins}</td>
                      <td>{r.losses}</td>
                      <td>{r.boutsWon}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="hint">Шар мөр: шигшээд гарах {season.playoffTeams} байранд багтсан баг.</p>
            </>
          ) : (
            <Empty title="Баг алга" />
          )
        }
      </DataView>
    </section>
  );
}

function MeetingModal({ season, m, onClose }: { season: Season; m?: Meeting; onClose: () => void }) {
  const teams = useFetch<SeasonTeam[]>(m ? null : `/altan/seasons/${season.id}/teams`).data ?? [];
  const [stage, setStage] = useState<Stage>(m?.stage ?? "league");
  const [round, setRound] = useState(String(m?.round ?? 1));
  const [homeId, setHome] = useState("");
  const [awayId, setAway] = useState("");
  const [date, setDate] = useState(m?.date ?? "");
  const [time, setTime] = useState(m?.time ?? "14:00");
  const [location, setLocation] = useState(m?.location ?? "");
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useBusy();
  const submit = () =>
    run(async () => {
      if (!m && (!homeId || !awayId)) return setError("Хоёр багаа сонгоно уу.");
      if (!date || !time || !location.trim()) return setError("Өдөр, цаг, байршлыг бөглөнө үү.");
      const when = { date, time, location: location.trim(), ...(stage === "league" && { round: Number(round) }) };
      try {
        await (m
          ? api(`/altan/meetings/${m.id}`, { method: "PUT", body: when })
          : api(`/altan/seasons/${season.id}/meetings`, { method: "POST", body: { ...when, stage, homeId: Number(homeId), awayId: Number(awayId) } }));
        invalidate();
        toast("Хадгаллаа.");
        onClose();
      } catch (e) {
        setError(errorText(e));
      }
    });
  const options = (except: string): [string, string][] => [["", "Сонгоно уу"], ...teams.filter((t) => String(t.id) !== except).map((t): [string, string] => [String(t.id), t.team.name])];
  return (
    <Modal title={m ? versus(m) : "Уулзалт нэмэх"} onClose={onClose} busy={busy} onSubmit={submit} footer={<Footer onClose={onClose} busy={busy} />}>
      {!m && <SelectField label="Шат" value={stage} onChange={(v) => setStage(v as Stage)} options={STAGES.map((s) => [s, s === "league" ? "Лиг" : STAGE[s]])} />}
      {stage === "league" && (
        <SelectField label="Тойрог" value={round} onChange={setRound} options={Array.from({ length: season.rounds }, (_, i): [string, string] => [String(i + 1), `${i + 1}-р тойрог`])} />
      )}
      {!m && (
        <div className="pair">
          <SelectField label="Эхний баг" value={homeId} onChange={setHome} options={options(awayId)} />
          <SelectField label="Хоёр дахь баг" value={awayId} onChange={setAway} options={options(homeId)} />
        </div>
      )}
      <div className="pair">
        <Field label="Өдөр" type="date" value={date} onChange={setDate} />
        <Field label="Цаг" type="time" value={time} onChange={setTime} hint="Улаанбаатарын цагаар." />
      </div>
      <Field label="Байршил" value={location} onChange={setLocation} />
      <FormError message={error} />
    </Modal>
  );
}

// An old meeting: only the final score, no bouts
function ScoreModal({ m, season, onClose }: { m: Meeting; season: Season; onClose: () => void }) {
  const [home, setHome] = useState(m.resultOnly ? String(m.homeScore) : "");
  const [away, setAway] = useState(m.resultOnly ? String(m.awayScore) : "");
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useBusy();
  const total = season.totalBouts;
  // The other side follows: the two always add up
  const type = (set: (v: string) => void, other: (v: string) => void) => (v: string) => {
    set(v);
    const n = Number(v);
    if (/^\d+$/.test(v) && n <= total) other(String(total - n));
  };
  const submit = () =>
    run(async () => {
      if (!/^\d+$/.test(home) || !/^\d+$/.test(away) || Number(home) + Number(away) !== total) return setError(`Хоёр багийн онооны нийлбэр ${total} байх ёстой.`);
      try {
        await api(`/altan/meetings/${m.id}/score`, { method: "POST", body: { homeScore: Number(home), awayScore: Number(away), seenNo: m.resultNo } });
        invalidate();
        toast("Оноо хадгалагдлаа.");
        onClose();
      } catch (e) {
        setError(errorText(e));
      }
    });
  return (
    <Modal title="Эцсийн оноо" onClose={onClose} busy={busy} onSubmit={submit} footer={<Footer onClose={onClose} busy={busy} />}>
      <p>
        {versus(m)}, {longDate(m.date)}. Зөвхөн апп дээр барилдааныг нь оруулаагүй хуучин уулзалтад.
        {m.hasLineup && " Оруулсан бүрэлдэхүүн арилна."}
      </p>
      <div className="pair">
        <Field label={m.home.name} inputMode="numeric" value={home} onChange={type(setHome, setAway)} data-autofocus />
        <Field label={m.away.name} inputMode="numeric" value={away} onChange={type(setAway, setHome)} />
      </div>
      <p className="hint">Нийлбэр нь {total}.</p>
      <FormError message={error} />
    </Modal>
  );
}

export function Footer({ onClose, busy, label = "Хадгалах" }: { onClose: () => void; busy: boolean; label?: string }) {
  return (
    <>
      <button type="button" className="btn soft" onClick={onClose} disabled={busy}>
        Болих
      </button>
      <button type="submit" className="btn red" disabled={busy}>
        {label}
      </button>
    </>
  );
}
