"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Field, SelectField } from "@/components/fields";
import { FormError } from "@/components/modal";
import { PageView } from "@/components/page";
import { DataView, Empty } from "@/components/states";
import { api } from "@/lib/api";
import { longDate } from "@/lib/format";
import { errorText, invalidate, useBusy, useFetch } from "@/lib/hooks";
import { toast } from "@/lib/toast";
import type { PointRule, Progress } from "@/lib/types";

const SIZES = [64, 128, 256, 512, 1024];

export function NewTournament() {
  const rules = useFetch<PointRule[]>("/point-rules");
  return (
    <PageView title="Шинэ тэмцээн" subtitle="Нийтэлмэгц үзэгч, бөхчүүдэд харагдана">
      <DataView load={rules}>{(r) => <Form rules={r} />}</DataView>
    </PageView>
  );
}

export function EditTournament({ id }: { id: number }) {
  const rules = useFetch<PointRule[]>("/point-rules");
  const load = useFetch<Progress>(`/tournaments/${id}`);
  return (
    <PageView title="Тэмцээн засах" subtitle={load.data?.name}>
      <DataView load={load}>
        {(t) =>
          ["draft", "registration", "closed"].includes(t.status) && !t.drawn ? (
            <DataView load={rules}>{(r) => <Form rules={r} t={t} />}</DataView>
          ) : (
            <Empty title="Оноолт хийсний дараа тэмцээний мэдээллийг засах боломжгүй" />
          )
        }
      </DataView>
    </PageView>
  );
}

function Form({ rules, t }: { rules: PointRule[]; t?: Progress }) {
  const router = useRouter();
  const [form, setForm] = useState({
    name: t?.name ?? "",
    date: t?.date ?? "",
    registrationOpensAt: t?.registrationOpensAt ?? "",
    registrationClosesAt: t?.registrationClosesAt ?? "",
    location: t?.location ?? "",
    size: t?.size ?? 128,
    pointRuleId: String(t?.pointRuleId ?? rules[0]?.id ?? ""),
  });
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useBusy();
  const set = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));
  const sizes = SIZES.includes(form.size) ? SIZES : [form.size, ...SIZES];

  const save = (publish: boolean) =>
    run(async () => {
      setError(null);
      if (!form.name.trim() || !form.date || !form.location.trim()) return setError("Нэр, болох өдөр, байршлыг бөглөнө үү.");
      const body = {
        ...form,
        name: form.name.trim(),
        location: form.location.trim(),
        registrationOpensAt: form.registrationOpensAt || null,
        registrationClosesAt: form.registrationClosesAt || null,
        pointRuleId: Number(form.pointRuleId),
      };
      try {
        const saved = t
          ? await api<{ id: number }>(`/tournaments/${t.id}`, { method: "PUT", body })
          : await api<{ id: number }>("/tournaments", { method: "POST", body: { ...body, publish } });
        invalidate();
        toast(t ? "Хадгаллаа." : publish ? "Нийтэллээ." : "Ноорог хадгаллаа.");
        router.push(`/tournaments/${saved.id}`);
      } catch (e) {
        setError(errorText(e));
      }
    });

  return (
    <form
      noValidate
      className="cols"
      style={{ marginTop: 6 }}
      onSubmit={(e) => {
        e.preventDefault();
        save(true);
      }}
    >
      <section className="wide">
        <Field label="Тэмцээний нэр" value={form.name} onChange={set("name")} maxLength={200} />
        <div className="pair">
          <Field label="Болох өдөр" type="date" value={form.date} onChange={set("date")} />
          <Field label="Бүртгэл хаах өдөр" type="date" value={form.registrationClosesAt} onChange={set("registrationClosesAt")} />
        </div>
        <Field label="Бүртгэл нээх өдөр (заавал биш)" type="date" value={form.registrationOpensAt} onChange={set("registrationOpensAt")} hint="Хоосон бол нийтэлмэгц нээгдэнэ." />
        <Field label="Байршил" value={form.location} onChange={set("location")} maxLength={200} />
        <div className="field" role="group" aria-label="Хэдэн бөх барилдах вэ?">
          <span className="label">Хэдэн бөх барилдах вэ?</span>
          <div className="sizes">
            {sizes.map((n) => (
              <button key={n} type="button" aria-pressed={n === form.size} onClick={() => setForm((f) => ({ ...f, size: n }))}>
                {n}
              </button>
            ))}
          </div>
        </div>
        <SelectField label="Хэн оролцох вэ?" value={form.pointRuleId} onChange={set("pointRuleId")} options={rules.map((r) => [String(r.id), r.name])} />
        <p className="hint">Чансааны оноог энэ сонголтоор бодно.</p>
        <FormError message={error} />
        <div className="form-actions">
          <button type="submit" className="btn red big" style={{ marginTop: 0 }} disabled={busy}>
            {t ? "Хадгалах" : "Нийтлэх"}
          </button>
          {!t && (
            <button type="button" className="btn soft big" disabled={busy} onClick={() => save(false)}>
              Ноорог хадгалах
            </button>
          )}
        </div>
      </section>
      <section className="side" style={{ marginTop: 16 }}>
        <strong className="label">Үзэгчид ингэж харагдана</strong>
        <div className="preview">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/steppe.jpg" alt="" />
          <div>
            <strong>{form.name || "Тэмцээний нэр"}</strong>
            <div>{longDate(form.date)}</div>
            <div>{form.location || "Байршил"}</div>
            <div className="tags">
              <span>{form.size} бөх</span>
              <span>{Math.ceil(Math.log2(form.size))} даваа</span>
            </div>
          </div>
        </div>
      </section>
    </form>
  );
}
