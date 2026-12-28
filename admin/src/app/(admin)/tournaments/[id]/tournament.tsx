"use client";

import { Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Avatar } from "@/components/avatar";
import { useConfirm } from "@/components/confirm";
import { DrawEditor, Pairs } from "@/components/draw";
import { PageView } from "@/components/page";
import { ReasonModal } from "@/components/reason";
import { DataView, Empty, Pill } from "@/components/states";
import { api, fetchAll } from "@/lib/api";
import { longDate, statusOf } from "@/lib/format";
import { invalidate, useFetch, useLoad } from "@/lib/hooks";
import type { Entry, Progress } from "@/lib/types";
import { AddWrestlers } from "./add-wrestlers";

export function TournamentPage({ id }: { id: number }) {
  const load = useFetch<Progress>(`/tournaments/${id}`);
  const t = load.data;
  return (
    <PageView title={t?.name ?? "Тэмцээн"} subtitle={t && `${longDate(t.date)}, ${t.location}`} actions={t && <Pill tone={statusOf(t).tone}>{statusOf(t).label}</Pill>}>
      <DataView load={load}>{(data) => <Detail t={data} />}</DataView>
    </PageView>
  );
}

function Detail({ t }: { t: Progress }) {
  const router = useRouter();
  const [dialog, confirm] = useConfirm();
  const post = (action: string, body?: unknown) => () => api(`/tournaments/${t.id}/${action}`, { method: "POST", body });
  const editable = ["draft", "registration", "closed"].includes(t.status) && !t.drawn;
  const first = t.rounds[0]?.matches ?? [];
  const about = (
    <p>
      {t.name}: {t.registered} бөх батлагдсан{t.pendingEntries > 0 && `, ${t.pendingEntries} хүсэлт хүлээгдэж байна`}.
    </p>
  );

  return (
    <>
      <div className="capacity">
        <strong>Бүртгүүлсэн</strong>
        <span className="bar" aria-hidden>
          <span style={{ width: `${Math.min(100, (t.registered / t.size) * 100)}%` }} />
        </span>
        <span>
          {t.registered} / {t.size} бөх
        </span>
      </div>
      <p className="hint">
        Бүртгэл нээх: {t.registrationOpensAt ? longDate(t.registrationOpensAt) : "нийтэлмэгц"}. Бүртгэл хаах: {t.registrationClosesAt ? longDate(t.registrationClosesAt) : "ажилтан хаана"}.
      </p>
      <div className="actions" style={{ marginTop: 16 }}>
        {t.status === "draft" && (
          <button type="button" className="btn red" onClick={() => confirm({ title: "Тэмцээнийг нийтлэх үү?", message: "Үзэгч, бөхчүүдэд харагдаж, бүртгэл нээгдэнэ.", confirmLabel: "Нийтлэх", action: post("publish"), success: "Нийтэллээ." })}>
            Нийтлэх
          </button>
        )}
        {t.status === "registration" && (
          <button
            type="button"
            className="btn red"
            onClick={() => confirm({ title: "Бүртгэлийг хаах уу?", message: <>{about}<p>Хаасны дараа бөх апп-аас хүсэлт илгээх боломжгүй. Дахин нээж болно.</p></>, confirmLabel: "Бүртгэл хаах", action: post("close"), success: "Бүртгэл хаагдлаа." })}
          >
            Бүртгэл хаах
          </button>
        )}
        {t.status === "closed" && !t.drawn && (
          <>
            <button
              type="button"
              className="btn red"
              onClick={() => confirm({ title: "1-р давааны оноолт хийх үү?", message: <>{about}<p>Бөхчүүдийг санамсаргүй сугалж хослуулна. Оноолт хийсний дараа бөх нэмэх, хасах боломжгүй. Та батлах хүртэл оноолт хэнд ч харагдахгүй.</p></>, confirmLabel: "Оноолт хийх", action: post("draw"), success: "Оноолт хийгдлээ. Хосуудыг шалгана уу." })}
            >
              Оноолт хийх
            </button>
            <button type="button" className="btn soft" onClick={() => confirm({ title: "Бүртгэлийг дахин нээх үү?", message: about, confirmLabel: "Дахин нээх", action: post("reopen"), success: "Бүртгэл нээгдлээ." })}>
              Бүртгэл дахин нээх
            </button>
          </>
        )}
        {t.status === "live" && (
          <Link className="btn red" href={`/results?t=${t.id}`}>
            Дүн оруулах
          </Link>
        )}
        {editable && (
          <Link className="btn soft" href={`/tournaments/${t.id}/edit`}>
            <Pencil size={18} aria-hidden /> Засах
          </Link>
        )}
        {t.status === "draft" && (
          <button
            type="button"
            className="btn soft no"
            onClick={() =>
              confirm({
                title: "Ноорог устгах уу?",
                message: `${t.name} бүр мөсөн устна.`,
                confirmLabel: "Устгах",
                danger: true,
                action: async () => {
                  await api(`/tournaments/${t.id}`, { method: "DELETE" });
                  router.replace("/tournaments");
                },
                success: "Ноорог устлаа.",
              })
            }
          >
            Устгах
          </button>
        )}
        {["registration", "closed", "live"].includes(t.status) && (
          <button
            type="button"
            className="btn soft no"
            onClick={() => confirm({ title: "Тэмцээнийг цуцлах уу?", message: <>{about}<p>Цуцалсан тэмцээнийг сэргээх боломжгүй, оноо бичигдэхгүй.</p></>, confirmLabel: "Тэмцээн цуцлах", danger: true, action: post("cancel"), success: "Тэмцээн цуцлагдлаа." })}
          >
            Цуцлах
          </button>
        )}
      </div>

      {t.status === "closed" && t.drawn && (
        <section className="section">
          <div className="section-head">
            <h2>1-р давааны оноолт</h2>
            <button
              type="button"
              className="btn red"
              onClick={() =>
                confirm({
                  title: "1-р давааг эхлүүлэх үү?",
                  wide: true,
                  message: (
                    <>
                      <p>{t.name}. Энэ оноолт үзэгч, бөхчүүдэд харагдана.</p>
                      <Pairs matches={first} />
                    </>
                  ),
                  confirmLabel: "Батлаад эхлүүлэх",
                  action: async () => {
                    try {
                      await post("start", { drawKey: t.drawKey })();
                    } catch (e) {
                      // The pairs changed meanwhile: show the new ones behind the message
                      invalidate();
                      throw e;
                    }
                    router.push(`/results?t=${t.id}`);
                  },
                  success: "Тэмцээн эхэллээ.",
                })
              }
            >
              Батлаад эхлүүлэх
            </button>
          </div>
          <DrawEditor tournamentId={t.id} matches={first} onChange={invalidate} />
        </section>
      )}
      {["live", "finished"].includes(t.status) && <Rounds t={t} />}
      <Entries t={t} open={["registration", "closed"].includes(t.status) && !t.drawn} />
      {dialog}
    </>
  );
}

function Rounds({ t }: { t: Progress }) {
  return (
    <section className="section">
      <h2>Даваанууд</h2>
      <ul className="list">
        {t.rounds.map((r) => (
          <li key={r.round}>
            <div className="info">
              <strong>{r.round}-р даваа</strong>
              <span>
                {r.done} / {r.total} барилдаан дууссан
                {!t.roundConfirmed && r.round === t.currentRound && ", оноолт батлагдаагүй"}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Entries({ t, open }: { t: Progress; open: boolean }) {
  const load = useLoad(`entries:${t.id}`, () => fetchAll<Entry>(`/tournaments/${t.id}/entries`));
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<Entry | null>(null);
  const [dialog, confirm] = useConfirm();
  const active = useMemo(() => (load.data ?? []).filter((e) => ["approved", "pending"].includes(e.status)), [load.data]);
  // Withdrawn earlier but in again: only the current entry is shown
  const withdrawn = useMemo(() => {
    const seen = new Set(active.map((e) => e.wrestler.id));
    return [...(load.data ?? [])].reverse().filter((e) => e.status === "withdrawn" && !seen.has(e.wrestler.id) && seen.add(e.wrestler.id));
  }, [load.data, active]);
  // A pending wrestler can be added too: that approves the request
  const entered = useMemo(() => new Set(active.filter((e) => e.status === "approved").map((e) => e.wrestler.id)), [active]);

  const row = (e: Entry, action?: React.ReactNode) => (
    <li key={e.id}>
      <Avatar photo={e.wrestler.photo} />
      <div className="info">
        <strong>{e.wrestler.name}</strong>
        <span>
          {e.wrestler.title.name}, {e.wrestler.aimag}
        </span>
        {e.status === "withdrawn" && <div>Хасагдсан: {e.reason || "шалтгаан бичээгүй"}</div>}
      </div>
      {e.status === "pending" && <Pill tone="gold">Хүлээгдэж байна</Pill>}
      {action}
    </li>
  );

  return (
    <section className="section">
      <div className="section-head">
        <h2>Бөхчүүд</h2>
        {t.status !== "draft" && (
          <button type="button" className="btn" disabled={!open || !load.data} onClick={() => setAdding(true)}>
            <Plus size={20} aria-hidden /> Бөх нэмэх
          </button>
        )}
      </div>
      {!open && ["closed", "live"].includes(t.status) && <p className="muted">Оноолт хийсэн тул бөх нэмэх, хасах боломжгүй.</p>}
      <DataView load={load}>
        {() => (
          <>
            {active.length ? (
              <ul className="list">
                {active.map((e) =>
                  row(
                    e,
                    ["registration", "closed"].includes(t.status) && (
                      <button type="button" className="btn soft no" disabled={!open} onClick={() => setRemoving(e)} aria-label={`${e.wrestler.name}: Хасах`}>
                        Хасах
                      </button>
                    ),
                  ),
                )}
              </ul>
            ) : (
              <Empty title="Бүртгүүлсэн бөх алга" />
            )}
            {withdrawn.length > 0 && (
              <>
                <h2 style={{ marginTop: 26 }}>Хасагдсан бөхчүүд</h2>
                <ul className="list">
                  {withdrawn.map((e) =>
                    row(
                      e,
                      open && (
                        <button
                          type="button"
                          className="btn soft"
                          onClick={() =>
                            confirm({
                              title: "Дахин нэмэх үү?",
                              message: `${e.wrestler.name}, ${t.name}`,
                              confirmLabel: "Дахин нэмэх",
                              action: () => api(`/tournaments/${t.id}/entries`, { method: "POST", body: { wrestlerIds: [e.wrestler.id] } }),
                              success: `${e.wrestler.name} дахин нэмэгдлээ.`,
                            })
                          }
                        >
                          Дахин нэмэх
                        </button>
                      ),
                    ),
                  )}
                </ul>
              </>
            )}
          </>
        )}
      </DataView>
      {adding && <AddWrestlers t={t} entered={entered} onClose={() => setAdding(false)} />}
      {removing && (
        <ReasonModal
          title="Тэмцээнээс хасах уу?"
          who={
            <p>
              <strong>{removing.wrestler.name}</strong>, {t.name}
            </p>
          }
          label="Хасах"
          action={(reason) => api(`/tournaments/${t.id}/entries/${removing.wrestler.id}`, { method: "DELETE", body: { reason } })}
          success={`${removing.wrestler.name} хасагдлаа.`}
          onClose={() => setRemoving(null)}
        />
      )}
      {dialog}
    </section>
  );
}
