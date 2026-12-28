"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Field, SelectField } from "@/components/fields";
import { FormError } from "@/components/modal";
import { PageView } from "@/components/page";
import { DataView } from "@/components/states";
import { api } from "@/lib/api";
import { errorText, invalidate, useBusy, useFetch } from "@/lib/hooks";
import { toast } from "@/lib/toast";
import type { TitleRow, Wrestler } from "@/lib/types";

export const titleOptions = (titles: TitleRow[]): [string, string][] => [["", "Цолгүй"], ...titles.map((t): [string, string] => [String(t.id), t.name])];

export function NewWrestler() {
  const titles = useFetch<TitleRow[]>("/titles");
  return (
    <PageView title="Бөх нэмэх" subtitle="Зургийг хадгалсны дараа нэмнэ">
      <div style={{ maxWidth: 760 }}>
        <DataView load={titles}>{(t) => <WrestlerForm titles={t} />}</DataView>
      </div>
    </PageView>
  );
}

export function WrestlerForm({ w, titles }: { w?: Wrestler; titles: TitleRow[] }) {
  const router = useRouter();
  const [form, setForm] = useState({
    name: w?.name ?? "",
    titleId: String(w?.title.id ?? ""),
    aimag: w?.aimag ?? "",
    sum: w?.sum ?? "",
    club: w?.club ?? "",
    sportsCommittee: w?.sportsCommittee ?? "",
    birthDate: w?.birthDate ?? "",
    height: String(w?.height ?? ""),
    weight: String(w?.weight ?? ""),
  });
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useBusy();
  const set = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));
  const number = (v: string) => (v.trim() ? Number(v) : null);

  const submit = () =>
    run(async () => {
      setError(null);
      if (!form.name.trim() || !form.aimag.trim()) return setError("Нэр, аймгийг бөглөнө үү.");
      const body = { ...form, titleId: number(form.titleId), height: number(form.height), weight: number(form.weight), birthDate: form.birthDate || null };
      try {
        const saved = await api<Wrestler>(w ? `/wrestlers/${w.id}` : "/wrestlers", { method: w ? "PUT" : "POST", body });
        invalidate();
        toast("Хадгаллаа.");
        if (!w) router.push(`/wrestlers/${saved.id}`);
      } catch (e) {
        setError(errorText(e));
      }
    });

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="pair roomy">
        <Field label="Нэр" value={form.name} onChange={set("name")} maxLength={100} />
        <SelectField label="Одоогийн цол" value={form.titleId} onChange={set("titleId")} options={titleOptions(titles)} />
        <Field label="Аймаг" value={form.aimag} onChange={set("aimag")} maxLength={100} />
        <Field label="Сум" value={form.sum} onChange={set("sum")} maxLength={100} />
        <Field label="Дэвжээ" value={form.club} onChange={set("club")} maxLength={100} />
        <Field label="Спорт хороо" value={form.sportsCommittee} onChange={set("sportsCommittee")} maxLength={100} />
        <Field label="Төрсөн огноо" type="date" value={form.birthDate} onChange={set("birthDate")} />
        <Field label="Өндөр (см)" type="number" inputMode="numeric" value={form.height} onChange={set("height")} />
        <Field label="Жин (кг)" type="number" inputMode="numeric" value={form.weight} onChange={set("weight")} />
      </div>
      <FormError message={error} />
      <button type="submit" className="btn red big" style={{ marginTop: 22 }} disabled={busy}>
        Хадгалах
      </button>
    </form>
  );
}
