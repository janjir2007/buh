"use client";

import { ZoomIn } from "lucide-react";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/avatar";
import { SearchBox, SelectField, Tabs } from "@/components/fields";
import { FormError, Modal } from "@/components/modal";
import { PageView } from "@/components/page";
import { ReasonModal } from "@/components/reason";
import { DataView, Empty, Loading, Pager } from "@/components/states";
import { api, apiBlob, toQuery } from "@/lib/api";
import { FIELD, LEVEL, longDate, UNIT } from "@/lib/format";
import { errorText, invalidate, useBusy, useFetch, useQueryState } from "@/lib/hooks";
import { toast } from "@/lib/toast";
import type { Counts, Page, RequestRow, RequestType, TitleRow, Tournament, Wrestler } from "@/lib/types";

const TABS: [RequestType, string][] = [
  ["entries", "Тэмцээнд орох"],
  ["roles", "Бөхийн эрх"],
  ["titles", "Шинэ цол"],
  ["profiles", "Мэдээлэл засах"],
];

const who = (r: RequestRow) => r.wrestler?.name ?? r.name ?? "";
function info(type: RequestType, r: RequestRow) {
  if (type === "entries") return `${r.wrestler!.title.name}, ${r.wrestler!.aimag}`;
  if (type === "roles") return [r.titleLevel ? LEVEL[r.titleLevel] : "Цолгүй", r.aimag, r.user?.phone].filter(Boolean).join(", ");
  if (type === "titles") return [`${r.title!.name} болсон`, r.year, r.naadam].filter(Boolean).join(", ");
  const unit = UNIT[r.field!] ?? "";
  return `${FIELD[r.field!] ?? r.field}: ${r.oldValue ? r.oldValue + unit : "хоосон"} → ${r.newValue}${unit}`;
}

export function Requests() {
  const q = useQueryState();
  const type = (TABS.find(([k]) => k === q.get("tab")) ?? TABS[0])[0];
  const tid = type === "entries" ? q.get("t") : "";
  const counts = useFetch<Counts>("/requests/counts").data;
  const load = useFetch<Page<RequestRow>>(`/requests/${type}${toQuery({ tournamentId: tid, page: q.page, limit: 30 })}`);
  // While a new tab loads, the old rows have another shape: do not draw them
  const shown = load.stale ? { ...load, data: undefined } : load;
  const [dialog, setDialog] = useState<{ kind: "reject" | "photo" | "role"; row: RequestRow } | null>(null);
  const [rowErrors, setRowErrors] = useState<Record<number, string>>({});
  const { busy, run } = useBusy();

  const approve = (r: RequestRow) =>
    run(async () => {
      try {
        await api(`/requests/${type}/${r.id}/approve`, { method: "POST" });
        toast(`${who(r)}: зөвшөөрлөө.`);
        setRowErrors({});
        invalidate();
      } catch (e) {
        setRowErrors({ [r.id]: errorText(e) });
      }
    });
  const reject = (r: RequestRow, reason: string) => api(`/requests/${type}/${r.id}/reject`, { method: "POST", body: { reason } });
  const askYes = (r: RequestRow) => (type === "roles" ? setDialog({ kind: "role", row: r }) : void approve(r));

  return (
    <PageView title="Хүсэлтүүд" subtitle="Бөхчүүдээс ирсэн хүсэлтийг шалгана">
      <Tabs label="Хүсэлтийн төрөл" value={type} items={TABS.map(([k, name]) => [k, counts ? `${name} (${counts[k]})` : name])} onChange={(tab) => q.set({ tab, t: null })} />
      {type === "entries" && <Capacity value={tid} onChange={(t) => q.set({ t })} />}
      <DataView load={shown}>
        {(data) =>
          data.items.length ? (
            <>
              <ul className="list">
                {data.items.map((r) => (
                  <li key={r.id}>
                    <Avatar photo={r.wrestler?.photo} />
                    <div className="info">
                      <strong>{who(r)}</strong>
                      <span>{info(type, r)}</span>
                      {r.tournament && (
                        <div>
                          {r.tournament.name}, {longDate(r.tournament.date)}
                        </div>
                      )}
                      {r.verified === true && <div><span className="pill blue">Дугаар баталгаажсан</span></div>}
                      {r.verified === false && (
                        <div>
                          <span className="pill gold">Дугаар баталгаажаагүй</span>
                          <div>Энэ дугаар бөхийнх мөн эсэхийг мессежийн кодоор шалгаагүй тул зөвшөөрөх боломжгүй. Татгалзвал бөх апп-аас дахин илгээнэ.</div>
                        </div>
                      )}
                      {rowErrors[r.id] && (
                        <div className="done-no" role="alert">
                          {rowErrors[r.id]}
                        </div>
                      )}
                    </div>
                    <div className="row-actions">
                      {(type === "roles" || type === "titles") && (
                        <button type="button" className="btn soft" onClick={() => setDialog({ kind: "photo", row: r })}>
                          <ZoomIn size={20} aria-hidden /> {type === "roles" ? "Үнэмлэх" : "Гэрчилгээ"}
                        </button>
                      )}
                      <button type="button" className="btn soft no" disabled={busy} onClick={() => setDialog({ kind: "reject", row: r })}>
                        Татгалзах
                      </button>
                      <button type="button" className="btn" disabled={busy || r.verified === false} onClick={() => askYes(r)}>
                        Зөвшөөрөх
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
              <Pager data={data} onPage={(page) => q.set({ page })} />
            </>
          ) : (
            <Empty title="Хүлээгдэж буй хүсэлт алга" />
          )
        }
      </DataView>
      {dialog?.kind === "reject" && (
        <ReasonModal
          title="Хүсэлтээс татгалзах уу?"
          who={
            <p>
              <strong>{who(dialog.row)}</strong>. {info(type, dialog.row)}
            </p>
          }
          label="Татгалзах"
          action={(reason) => reject(dialog.row, reason)}
          success={`${who(dialog.row)}: татгалзлаа.`}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.kind === "photo" && (
        <Modal
          title={who(dialog.row)}
          wide
          onClose={() => setDialog(null)}
          footer={
            <button type="button" className="btn soft" onClick={() => setDialog(null)}>
              Хаах
            </button>
          }
        >
          <p className="muted" style={{ marginBottom: 10 }}>
            {info(type, dialog.row)}
          </p>
          <PrivatePhoto path={`/requests/${type}/${dialog.row.id}/photo`} alt={type === "roles" ? "Үнэмлэхийн зураг" : "Гэрчилгээний зураг"} />
        </Modal>
      )}
      {dialog?.kind === "role" && <RoleModal row={dialog.row} onClose={() => setDialog(null)} />}
    </PageView>
  );
}

function Capacity({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const open = useFetch<Page<Tournament>>("/tournaments?status=registration&limit=100").data?.items ?? [];
  const closed = useFetch<Page<Tournament>>("/tournaments?status=closed&limit=100").data?.items ?? [];
  // Not opened yet: nobody can have asked to enter
  const all = [...open, ...closed].filter((x) => x.registration !== "opens_later");
  if (!all.length) return null;
  const t = all.length === 1 ? all[0] : all.find((x) => String(x.id) === value);
  return (
    <>
      {all.length > 1 && <SelectField label="Тэмцээн" value={value} onChange={onChange} options={[["", "Бүх тэмцээн"], ...all.map((x): [string, string] => [String(x.id), x.name])]} />}
      {t && (
        <div className="capacity">
          <strong>{t.name}</strong>
          <span className="bar" aria-hidden>
            <span style={{ width: `${Math.min(100, (t.registered / t.size) * 100)}%` }} />
          </span>
          <span>
            {t.registered} / {t.size} бөх
          </span>
        </div>
      )}
    </>
  );
}

// ID cards and certificates are private: loaded with the token, kept only in memory.
function PrivatePhoto({ path, alt }: { path: string; alt: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let made: string | null = null;
    let gone = false;
    apiBlob(path)
      .then((blob) => {
        if (gone) return;
        made = URL.createObjectURL(blob);
        setUrl(made);
      })
      .catch((e) => !gone && setError(errorText(e)));
    return () => {
      gone = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [path]);
  if (error) return <FormError message={error} />;
  // eslint-disable-next-line @next/next/no-img-element
  return url ? <img className="big-photo" src={url} alt={alt} /> : <Loading />;
}

// Which wrestler is this person? Link an existing one, or create a new one.
function RoleModal({ row, onClose }: { row: RequestRow; onClose: () => void }) {
  const [search, setSearch] = useState(row.name ?? "");
  const [choice, setChoice] = useState<number | "new" | null>(null);
  const [titleId, setTitleId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const found = useFetch<Page<Wrestler>>(`/wrestlers${toQuery({ q: search, limit: 20 })}`);
  const titles = useFetch<TitleRow[]>("/titles").data ?? [];
  const { busy, run } = useBusy();

  const submit = () =>
    run(async () => {
      if (choice === null) return setError("Бүртгэлтэй бөхөөс сонгох эсвэл шинээр үүсгэнэ үү.");
      try {
        await api(`/requests/roles/${row.id}/approve`, { method: "POST", body: choice === "new" ? { create: true, titleId: titleId ? Number(titleId) : null } : { wrestlerId: choice } });
        invalidate();
        toast(`${row.name}: бөхийн эрх олголоо.`);
        onClose();
      } catch (e) {
        setError(errorText(e));
      }
    });

  return (
    <Modal
      title="Бөхийн эрх олгох"
      wide
      onClose={onClose}
      busy={busy}
      onSubmit={submit}
      footer={
        <>
          <button type="button" className="btn soft" onClick={onClose} disabled={busy}>
            Болих
          </button>
          <button type="submit" className="btn red" disabled={busy || choice === null}>
            Зөвшөөрөх
          </button>
        </>
      }
    >
      <p>
        <strong>{row.name}</strong>. {info("roles", row)}
      </p>
      <div className="photo-short" style={{ margin: "14px 0" }}>
        <PrivatePhoto path={`/requests/roles/${row.id}/photo`} alt="Үнэмлэхийн зураг" />
      </div>
      <strong>Аль бөх вэ?</strong>
      <SearchBox label="Нэр эсвэл аймгаар хайх" value={search} onChange={setSearch} />
      <div className="choices" role="radiogroup" aria-label="Бөх сонгох">
        <DataView load={found}>
          {(data) => (
            <>
              {data.items.map((w) => (
                <label key={w.id} className={`choice ${w.linked ? "off" : ""}`}>
                  <input type="radio" name="who" checked={choice === w.id} disabled={w.linked} onChange={() => setChoice(w.id)} />
                  <Avatar photo={w.photo} size={48} />
                  <span className="info">
                    <strong>{w.name}</strong>
                    <span>
                      {w.title.name}, {w.aimag}
                    </span>
                  </span>
                  {w.linked && <span className="muted">Өөр хүнтэй холбоотой</span>}
                </label>
              ))}
              {!data.items.length && <p className="hint">Ийм нэртэй бөх бүртгэлд алга.</p>}
            </>
          )}
        </DataView>
      </div>
      <label className="choice">
        <input type="radio" name="who" checked={choice === "new"} onChange={() => setChoice("new")} />
        <span className="info">
          <strong>Шинэ бөх үүсгэх</strong>
          <span>
            {row.name}, {row.aimag}
          </span>
        </span>
      </label>
      {choice === "new" && <SelectField label="Цол" value={titleId} onChange={setTitleId} options={[["", "Цолгүй"], ...titles.map((x): [string, string] => [String(x.id), x.name])]} />}
      <FormError message={error} />
    </Modal>
  );
}
