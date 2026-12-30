"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { useConfirm } from "@/components/confirm";
import { Field } from "@/components/fields";
import { FormError, Modal } from "@/components/modal";
import { Empty, Pill } from "@/components/states";
import { api } from "@/lib/api";
import { SEASON_STATUS } from "@/lib/format";
import { errorText, invalidate, useBusy, useQueryState } from "@/lib/hooks";
import { toast } from "@/lib/toast";
import type { Season } from "@/lib/types";
import { Footer } from "./meetings";

// Owner only (the server checks too)
export function SeasonTab({ season }: { season?: Season }) {
  const q = useQueryState();
  const [editing, setEditing] = useState<"new" | "edit" | null>(null);
  const [dialog, confirm] = useConfirm();
  const post = (path: string, method: "POST" | "DELETE" = "POST") => () => api(`/altan/seasons/${season!.id}${path}`, { method });
  const facts: [string, string | number][] = season
    ? [
        ["Тойрог", season.rounds],
        ["Уулзалтад баг бүрээс барилдах бөх", season.lineupSize],
        ["Багийн бөх, хамгийн ихдээ", season.squadSize],
        ["Шигшээд гарах баг", season.playoffTeams],
        ["Нэг уулзалтын барилдаан", season.totalBouts],
        ["Хожих оноо", season.winningScore],
      ]
    : [];
  return (
    <section className="section">
      <div className="section-head">
        <h2>{season ? season.name : "Улирал"}</h2>
        <button type="button" className="btn soft" onClick={() => setEditing("new")}>
          <Plus size={20} aria-hidden /> Шинэ улирал
        </button>
      </div>
      {season ? (
        <>
          <Pill tone={SEASON_STATUS[season.status].tone}>{SEASON_STATUS[season.status].label}</Pill>
          <dl className="facts">
            {facts.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <p className="hint">Хожих оноог бөхийн тооноос автоматаар бодно. Улирал эхэлсний дараа зөвхөн нэрийг нь засна.</p>
          <div className="row-actions" style={{ marginTop: 18 }}>
            {season.status !== "finished" && (
              <button type="button" className="btn soft" onClick={() => setEditing("edit")}>
                Засах
              </button>
            )}
            {season.status === "draft" && (
              <>
                <button
                  type="button"
                  className="btn red"
                  onClick={() =>
                    confirm({
                      title: "Улирлыг эхлүүлэх үү?",
                      message: "Апп-д харагдана. Үүний дараа баг нэмэх, хасах, тохиргоог өөрчлөх боломжгүй. Багийн бөхчүүдийг засаж болно.",
                      confirmLabel: "Эхлүүлэх",
                      action: post("/start"),
                      success: "Улирал эхэллээ.",
                    })
                  }
                >
                  Улирлыг эхлүүлэх
                </button>
                <button type="button" className="btn soft no" onClick={() => confirm({ title: "Улирлыг устгах уу?", message: `${season.name}, багуудын бүрэлдэхүүн хамт устна.`, confirmLabel: "Устгах", danger: true, action: post("", "DELETE"), success: "Улирал устлаа." })}>
                  Устгах
                </button>
              </>
            )}
            {season.status === "live" && (
              <button
                type="button"
                className="btn red"
                onClick={() =>
                  confirm({ title: "Улирлыг дуусгах уу?", danger: true, message: "Үүний дараа нэг ч дүн, багийг засах боломжгүй.", confirmLabel: "Улирлыг дуусгах", action: post("/finish"), success: "Улирал дууслаа." })
                }
              >
                Улирлыг дуусгах
              </button>
            )}
          </div>
        </>
      ) : (
        <Empty title="Улирал хараахан алга" />
      )}
      {editing && <SeasonModal season={editing === "edit" ? season : undefined} onClose={() => setEditing(null)} onSaved={(s) => editing === "new" && q.set({ tab: "season", s: s.id })} />}
      {dialog}
    </section>
  );
}

const NUMBERS = [
  ["rounds", "Тойргийн тоо", "7"],
  ["lineupSize", "Уулзалтад баг бүрээс барилдах бөх", "5"],
  ["squadSize", "Багийн бөх, хамгийн ихдээ", "8"],
  ["playoffTeams", "Шигшээд гарах баг", "4"],
] as const;

function SeasonModal({ season, onClose, onSaved }: { season?: Season; onClose: () => void; onSaved: (s: Season) => void }) {
  const [name, setName] = useState(season?.name ?? "");
  const [values, setValues] = useState<Record<string, string>>(Object.fromEntries(NUMBERS.map(([k, , d]) => [k, String(season?.[k] ?? d)])));
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useBusy();
  const started = season?.status === "live";
  const submit = () =>
    run(async () => {
      if (!name.trim()) return setError("Улирлын нэрийг бөглөнө үү.");
      try {
        const body = { name: name.trim(), ...(!started && values) };
        const saved = await api<Season>(season ? `/altan/seasons/${season.id}` : "/altan/seasons", { method: season ? "PUT" : "POST", body });
        invalidate();
        toast("Хадгаллаа.");
        onSaved(saved);
        onClose();
      } catch (e) {
        setError(errorText(e));
      }
    });
  return (
    <Modal title={season ? "Улирал засах" : "Шинэ улирал"} onClose={onClose} busy={busy} onSubmit={submit} footer={<Footer onClose={onClose} busy={busy} />}>
      <Field label="Нэр" value={name} onChange={setName} placeholder="2026–2027" data-autofocus />
      {!started && (
        <div className="pair roomy">
          {NUMBERS.map(([k, label]) => (
            <Field key={k} label={label} inputMode="numeric" value={values[k]} onChange={(v) => setValues({ ...values, [k]: v })} />
          ))}
        </div>
      )}
      <FormError message={error} />
    </Modal>
  );
}
