"use client";

import { Plus, Trash2, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useConfirm } from "@/components/confirm";
import { Field, SelectField } from "@/components/fields";
import { FormError, Modal } from "@/components/modal";
import { PageView } from "@/components/page";
import { DataView, Pill } from "@/components/states";
import { api } from "@/lib/api";
import { useAdmin } from "@/lib/auth";
import { photoSrc } from "@/lib/format";
import { errorText, invalidate, useBusy, useFetch } from "@/lib/hooks";
import { toast } from "@/lib/toast";
import type { TitleHistory, TitleRow, Wrestler } from "@/lib/types";
import { titleOptions, WrestlerForm } from "../form";

export function WrestlerPage({ id }: { id: number }) {
  const load = useFetch<Wrestler>(`/wrestlers/${id}`);
  const titles = useFetch<TitleRow[]>("/titles");
  const w = load.data;
  return (
    <PageView title={w?.name ?? "Бөх"} subtitle={w && `${w.title.name}, ${w.aimag}`}>
      <DataView load={load}>
        {(data) => (
          <DataView load={titles}>
            {(list) => (
              <div className="cols">
                <section className="wide">
                  <h2>Мэдээлэл</h2>
                  {/* A new title elsewhere on this page must show here, so the form restarts with it */}
                  <WrestlerForm key={data.title.id ?? 0} w={data} titles={list} />
                </section>
                <div className="side">
                  <Photos w={data} />
                  <History w={data} titles={list} />
                  <Account w={data} />
                  <Remove w={data} />
                </div>
              </div>
            )}
          </DataView>
        )}
      </DataView>
    </PageView>
  );
}

function Photos({ w }: { w: Wrestler }) {
  return (
    <section className="box">
      <h2>Зураг</h2>
      <div className="pair" style={{ marginTop: 12, gap: 16 }}>
        <Photo w={w} field="photo" label="Энгийн зураг" />
        <Photo w={w} field="cutout" label="Дэвсгэргүй зураг" />
      </div>
      <p className="hint">jpg, png, webp. 5MB хүртэл.</p>
    </section>
  );
}

function Photo({ w, field, label }: { w: Wrestler; field: "photo" | "cutout"; label: string }) {
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useBusy();
  const src = photoSrc(w[field]);
  const upload = (file: File | undefined) =>
    file &&
    run(async () => {
      setError(null);
      const body = new FormData();
      body.append("image", file);
      try {
        await api(`/wrestlers/${w.id}/${field}`, { method: "POST", body });
        invalidate();
        toast("Зураг солигдлоо.");
      } catch (e) {
        setError(errorText(e));
      }
    });
  return (
    <div>
      <span className="label">{label}</span>
      <div style={{ margin: "8px 0" }}>
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className={`photo ${field === "cutout" ? "cut" : ""}`} src={src} alt={`${w.name}, ${label.toLowerCase()}`} />
        ) : (
          <div className="photo" />
        )}
      </div>
      <label className="btn soft file" style={{ background: "#fff" }}>
        <Upload size={18} aria-hidden /> {busy ? "Илгээж байна…" : src ? "Солих" : "Оруулах"}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          aria-label={`${label} оруулах`}
          disabled={busy}
          onChange={(e) => {
            upload(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </label>
      <FormError message={error} />
    </div>
  );
}

function History({ w, titles }: { w: Wrestler; titles: TitleRow[] }) {
  const load = useFetch<TitleHistory[]>(`/wrestlers/${w.id}/titles`);
  const [adding, setAdding] = useState(false);
  const [removed, setRemoved] = useState<TitleHistory | null>(null);
  const [dialog, confirm] = useConfirm();
  return (
    <section className="box">
      <div className="section-head">
        <h2>Цолны түүх</h2>
        <button type="button" className="btn" onClick={() => setAdding(true)}>
          <Plus size={18} aria-hidden /> Цол нэмэх
        </button>
      </div>
      <DataView load={load}>
        {(rows) =>
          rows.length ? (
            <ul className="list">
              {rows.map((r) => (
                <li key={r.id}>
                  <div className="info">
                    <strong>{r.title.name}</strong>
                    <span>{[r.year, r.naadam].filter(Boolean).join(", ")}</span>
                  </div>
                  <button
                    type="button"
                    className="btn soft icon-only no"
                    style={{ background: "#fff" }}
                    aria-label={`${r.title.name}, ${r.year}: устгах`}
                    onClick={() =>
                      confirm({
                        title: "Цолны бичлэгийг устгах уу?",
                        danger: true,
                        confirmLabel: "Устгах",
                        message: (
                          <>
                            <p>
                              <strong>{w.name}</strong>: {r.title.name}, {r.year}
                            </p>
                            <p>Дараа нь одоогийн цолыг шалгаж сонгоно.</p>
                          </>
                        ),
                        action: async () => {
                          await api(`/wrestlers/${w.id}/titles/${r.id}`, { method: "DELETE" });
                          setRemoved(r);
                        },
                      })
                    }
                  >
                    <Trash2 size={20} aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">Цолны бичлэг алга.</p>
          )
        }
      </DataView>
      {adding && <AddTitle w={w} titles={titles} onClose={() => setAdding(false)} />}
      {dialog}
      {removed && <CurrentTitle w={w} removed={removed} titles={titles} left={(load.data ?? []).filter((r) => r.id !== removed.id)} onClose={() => setRemoved(null)} />}
    </section>
  );
}

function AddTitle({ w, titles, onClose }: { w: Wrestler; titles: TitleRow[]; onClose: () => void }) {
  const [titleId, setTitleId] = useState(String(titles[0]?.id ?? ""));
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [naadam, setNaadam] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useBusy();
  const submit = () =>
    run(async () => {
      try {
        await api(`/wrestlers/${w.id}/titles`, { method: "POST", body: { titleId: Number(titleId), year: Number(year), naadam: naadam.trim() } });
        invalidate();
        toast("Цол нэмэгдлээ.");
        onClose();
      } catch (e) {
        setError(errorText(e));
      }
    });
  return (
    <Modal
      title={`${w.name}: цол нэмэх`}
      onClose={onClose}
      busy={busy}
      onSubmit={submit}
      footer={
        <>
          <button type="button" className="btn soft" onClick={onClose} disabled={busy}>
            Болих
          </button>
          <button type="submit" className="btn red" disabled={busy}>
            Нэмэх
          </button>
        </>
      }
    >
      <SelectField label="Цол" value={titleId} onChange={setTitleId} options={titles.map((t) => [String(t.id), t.name])} data-autofocus />
      <Field label="Авсан он" type="number" inputMode="numeric" value={year} onChange={setYear} />
      <Field label="Аль наадам (заавал биш)" value={naadam} onChange={setNaadam} maxLength={200} />
      <p className="hint">Одоогийн цолноос өндөр бол одоогийн цол нь болно.</p>
      <FormError message={error} />
    </Modal>
  );
}

// After a deletion the current title may be wrong: staff must look and choose.
function CurrentTitle({ w, removed, titles, left, onClose }: { w: Wrestler; removed: TitleHistory; titles: TitleRow[]; left: TitleHistory[]; onClose: () => void }) {
  // The current title has no record left: nothing is chosen in advance
  const [titleId, setTitleId] = useState(left.some((r) => r.title.id === w.title.id) ? String(w.title.id) : "?");
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useBusy();
  const submit = () =>
    run(async () => {
      if (titleId === "?") return setError("Одоогийн цолыг сонгоно уу.");
      try {
        await api(`/wrestlers/${w.id}`, { method: "PUT", body: { titleId: titleId ? Number(titleId) : null } });
        invalidate();
        toast("Одоогийн цол хадгалагдлаа.");
        onClose();
      } catch (e) {
        setError(errorText(e));
      }
    });
  return (
    <Modal
      title="Одоогийн цолыг шалгана уу"
      required
      onClose={onClose}
      busy={busy}
      onSubmit={submit}
      footer={
        <button type="submit" className="btn red" disabled={busy}>
          Энэ цол зөв
        </button>
      }
    >
      <div className="confirm-text">
        <p>
          <strong>{w.name}</strong>. Устгасан: {removed.title.name}, {removed.year}.
        </p>
        <p>{left.length ? `Үлдсэн: ${left.map((r) => `${r.title.name} (${r.year})`).join(", ")}.` : "Цолны түүхэнд бичлэг үлдээгүй."}</p>
      </div>
      <SelectField label="Одоогийн цол" value={titleId} onChange={setTitleId} options={[...(titleId === "?" ? [["?", "Сонгоно уу"] as [string, string]] : []), ...titleOptions(titles)]} data-autofocus />
      <FormError message={error} />
    </Modal>
  );
}

function Account({ w }: { w: Wrestler }) {
  const admin = useAdmin();
  const [dialog, confirm] = useConfirm();
  return (
    <section className="box">
      <div className="section-head">
        <h2>Апп-ын хэрэглэгч</h2>
        <Pill tone={w.user ? "blue" : "gold"}>{w.user ? "Холбогдсон" : "Холбоогүй"}</Pill>
      </div>
      <p>{w.user ? [w.user.name, w.user.phone].filter(Boolean).join(", ") : "Энэ бөх апп-аар нэвтэрдэггүй."}</p>
      {w.user && admin.role === "owner" && (
        <button
          type="button"
          className="btn soft no"
          style={{ marginTop: 12, background: "#fff" }}
          onClick={() =>
            confirm({
              title: "Хэрэглэгчийг салгах уу?",
              danger: true,
              confirmLabel: "Салгах",
              message: (
                <>
                  <p>
                    <strong>{[w.user!.name, w.user!.phone].filter(Boolean).join(", ")}</strong> нь <strong>{w.name}</strong> бөхийн эрхгүй болно.
                  </p>
                  <p>Бөхийн мэдээлэл, дүн, оноо хэвээр үлдэнэ.</p>
                </>
              ),
              action: () => api(`/wrestlers/${w.id}/user`, { method: "DELETE" }),
              success: "Хэрэглэгчийг салгалаа.",
            })
          }
        >
          Хэрэглэгчийг салгах
        </button>
      )}
      {w.user && admin.role !== "owner" && <p className="hint">Буруу хүнтэй холбогдсон бол эзэмшигчид хэлнэ үү.</p>}
      {dialog}
    </section>
  );
}

function Remove({ w }: { w: Wrestler }) {
  const router = useRouter();
  const [dialog, confirm] = useConfirm();
  return (
    <div style={{ marginTop: 16 }}>
      <button
        type="button"
        className="btn soft no"
        onClick={() =>
          confirm({
            title: "Бөхийг устгах уу?",
            danger: true,
            confirmLabel: "Устгах",
            message: `${w.name}, ${w.aimag}. Барилдсан эсвэл оноотой бөхийг устгах боломжгүй.`,
            action: async () => {
              await api(`/wrestlers/${w.id}`, { method: "DELETE" });
              router.replace("/wrestlers");
            },
            success: "Бөх устлаа.",
          })
        }
      >
        Бөхийг устгах
      </button>
      {dialog}
    </div>
  );
}
