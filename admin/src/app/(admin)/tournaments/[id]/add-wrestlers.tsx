"use client";

import { useState } from "react";
import { Avatar } from "@/components/avatar";
import { SearchBox } from "@/components/fields";
import { FormError, Modal } from "@/components/modal";
import { DataView, Empty } from "@/components/states";
import { api, ApiError, toQuery } from "@/lib/api";
import { errorText, invalidate, useBusy, useFetch } from "@/lib/hooks";
import { toast } from "@/lib/toast";
import type { Page, Progress, Wrestler } from "@/lib/types";

// One or many at once. The server adds all or none; the reason is shown beside each wrestler.
export function AddWrestlers({ t, entered, onClose }: { t: Progress; entered: Set<number>; onClose: () => void }) {
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<Map<number, string>>(new Map());
  const [errors, setErrors] = useState<Map<number, string>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const load = useFetch<Page<Wrestler>>(`/wrestlers${toQuery({ q: search, limit: 50 })}`);
  const { busy, run } = useBusy();

  const toggle = (id: number, name: string) => {
    setPicked((p) => {
      const next = new Map(p);
      if (!next.delete(id)) next.set(id, name);
      return next;
    });
    setErrors((p) => {
      const next = new Map(p);
      next.delete(id);
      return next;
    });
  };
  const submit = () =>
    run(async () => {
      if (!picked.size) return setError("Бөхөө сонгоно уу.");
      setError(null);
      try {
        await api(`/tournaments/${t.id}/entries`, { method: "POST", body: { wrestlerIds: [...picked.keys()] } });
        invalidate();
        toast(`${picked.size} бөх нэмлээ.`);
        onClose();
      } catch (e) {
        const list = e instanceof ApiError ? e.errors : undefined;
        setErrors(new Map(list?.map((x) => [x.wrestlerId, x.reason])));
        setError(list?.length ? "Нэг ч бөх нэмэгдсэнгүй. Доорх бөхчүүдийг хасаад дахин оролдоно уу." : errorText(e));
      }
    });

  return (
    <Modal
      title="Бөх нэмэх"
      wide
      onClose={onClose}
      busy={busy}
      onSubmit={submit}
      footer={
        <>
          <span className="muted" style={{ marginRight: "auto", alignSelf: "center" }} aria-live="polite">
            {picked.size} сонгосон, {Math.max(0, t.size - t.registered)} суудал сул
          </span>
          <button type="button" className="btn soft" onClick={onClose} disabled={busy}>
            Болих
          </button>
          <button type="submit" className="btn red" disabled={busy || !picked.size}>
            Нэмэх
          </button>
        </>
      }
    >
      <FormError message={error} />
      {errors.size > 0 && (
        <ul className="list">
          {[...errors].map(([id, reason]) => (
            <li key={id}>
              <div className="info">
                <strong>{picked.get(id)}</strong>
                <span className="done-no">{reason}</span>
              </div>
              <button type="button" className="btn soft" onClick={() => toggle(id, "")}>
                Сонголтоос хасах
              </button>
            </li>
          ))}
        </ul>
      )}
      <SearchBox label="Нэр эсвэл аймгаар хайх" value={search} onChange={setSearch} />
      <div className="choices">
        <DataView load={load}>
          {(data) => (
            <>
              {data.items.map((w) => (
                <label key={w.id} className={`choice ${entered.has(w.id) ? "off" : ""}`}>
                  <input type="checkbox" checked={picked.has(w.id)} disabled={entered.has(w.id) || busy} onChange={() => toggle(w.id, w.name)} />
                  <Avatar photo={w.photo} size={48} />
                  <span className="info">
                    <strong>{w.name}</strong>
                    <span>
                      {w.title.name}, {w.aimag}
                    </span>
                  </span>
                  {entered.has(w.id) && <span className="muted">Бүртгэлтэй</span>}
                </label>
              ))}
              {!data.items.length && <Empty title="Бөх олдсонгүй" />}
              {data.total > data.items.length && <p className="hint">Эхний {data.items.length} бөхийг харуулав. Нэрээр нь хайна уу.</p>}
            </>
          )}
        </DataView>
      </div>
    </Modal>
  );
}
