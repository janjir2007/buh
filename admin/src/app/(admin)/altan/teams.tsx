"use client";

import { ArrowUp, ChevronLeft, Plus, Trash2, Upload } from "lucide-react";
import { useState } from "react";
import { Avatar } from "@/components/avatar";
import { useConfirm } from "@/components/confirm";
import { Field, SearchBox, SelectField, TextArea } from "@/components/fields";
import { FormError, Modal } from "@/components/modal";
import { DataView, Empty, Pill } from "@/components/states";
import { api, toQuery } from "@/lib/api";
import { errorText, invalidate, useBusy, useFetch, useQueryState } from "@/lib/hooks";
import { toast } from "@/lib/toast";
import type { Card, Coach, Page, Season, SeasonTeam, Team, Wrestler } from "@/lib/types";
import { Footer } from "./meetings";
import { Tile } from "./parts";

export function Teams({ season }: { season: Season }) {
  const q = useQueryState();
  const load = useFetch<SeasonTeam[]>(`/altan/seasons/${season.id}/teams`);
  const [adding, setAdding] = useState(false);
  const chosen = Number(q.get("team"));
  return (
    <DataView load={load}>
      {(list) => {
        const entry = list.find((e) => e.id === chosen);
        if (entry) return <TeamPage key={entry.id} season={season} entry={entry} onBack={() => q.set({ team: null })} />;
        return (
          <section>
            <div className="section-head">
              <h2>Багууд</h2>
              {season.status === "draft" && (
                <button type="button" className="btn" onClick={() => setAdding(true)}>
                  <Plus size={20} aria-hidden /> Баг нэмэх
                </button>
              )}
            </div>
            <ul className="list">
              {list.map((e) => (
                <li key={e.id}>
                  <Tile team={e.team} />
                  <div className="info">
                    <strong>{e.team.name}</strong>
                    {e.team.subtitle && <span>{e.team.subtitle}</span>}
                  </div>
                  <span className="muted">
                    {e.members.length} / {season.squadSize} бөх
                  </span>
                  {!e.members.some((m) => m.captain) && <Pill tone="gold">Ахлагчгүй</Pill>}
                  <button type="button" className="btn soft" onClick={() => q.set({ team: e.id })} aria-label={`${e.team.name}: нээх`}>
                    Нээх
                  </button>
                </li>
              ))}
            </ul>
            {!list.length && <Empty title="Баг хараахан алга" />}
            {adding && <AddTeam season={season} entered={list.map((e) => e.team.id)} onClose={() => setAdding(false)} onAdded={(e) => q.set({ team: e.id })} />}
          </section>
        );
      }}
    </DataView>
  );
}

function AddTeam({ season, entered, onClose, onAdded }: { season: Season; entered: number[]; onClose: () => void; onAdded: (e: SeasonTeam) => void }) {
  const known = (useFetch<Team[]>("/altan/teams").data ?? []).filter((t) => !entered.includes(t.id));
  const [teamId, setTeamId] = useState("");
  const [name, setName] = useState("");
  const [letters, setLetters] = useState("");
  const [color, setColor] = useState("#12309b");
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useBusy();
  const submit = () =>
    run(async () => {
      if (!teamId && (!name.trim() || !letters.trim())) return setError("Багийн нэр, 2 үсгийг бөглөнө үү.");
      try {
        const body = teamId ? { teamId: Number(teamId) } : { name, letters, color };
        const entry = await api<SeasonTeam>(`/altan/seasons/${season.id}/teams`, { method: "POST", body });
        invalidate();
        toast("Баг нэмлээ.");
        onAdded(entry);
        onClose();
      } catch (e) {
        setError(errorText(e));
      }
    });
  return (
    <Modal title="Баг нэмэх" onClose={onClose} busy={busy} onSubmit={submit} footer={<Footer onClose={onClose} busy={busy} label="Нэмэх" />}>
      {known.length > 0 && <SelectField label="Өмнөх улирлын баг" value={teamId} onChange={setTeamId} options={[["", "Шинэ баг"], ...known.map((t): [string, string] => [String(t.id), t.name])]} />}
      {!teamId && (
        <>
          <Field label="Багийн нэр" value={name} onChange={setName} maxLength={60} />
          <div className="pair">
            <Field label="2 үсэг" value={letters} onChange={setLetters} maxLength={2} hint="Лого байхгүй үед харагдана." />
            <Field label="Өнгө" type="color" value={color} onChange={setColor} />
          </div>
        </>
      )}
      <FormError message={error} />
    </Modal>
  );
}

function TeamPage({ season, entry, onBack }: { season: Season; entry: SeasonTeam; onBack: () => void }) {
  const [dialog, confirm] = useConfirm();
  const { team } = entry;
  const editable = season.status !== "finished";
  return (
    <>
      <div className="section-head">
        <div className="actions">
          <button type="button" className="btn soft icon-only" onClick={onBack} aria-label="Багууд руу буцах">
            <ChevronLeft size={22} aria-hidden />
          </button>
          <Tile team={team} />
          <h2>{team.name}</h2>
        </div>
        {season.status === "draft" && (
          <button
            type="button"
            className="btn soft no"
            onClick={() =>
              confirm({
                title: "Багийг улирлаас хасах уу?",
                message: `${team.name}: энэ улирлын бөхчүүд, дасгалжуулагч хамт арилна. Багийн мэдээлэл үлдэнэ.`,
                confirmLabel: "Багийг хасах",
                danger: true,
                action: () => api(`/altan/entries/${entry.id}`, { method: "DELETE" }),
                success: "Багийг хаслаа.",
              })
            }
          >
            Улирлаас хасах
          </button>
        )}
      </div>
      <div className="cols">
        <div className="wide">
          {/* Someone else changed the squad: start again from the new list */}
          <Members key={entry.members.map((m) => `${m.id}${m.captain}`).join()} season={season} entry={entry} editable={editable} />
          <Coaches entry={entry} editable={editable} />
        </div>
        <div className="side">
          <TeamForm team={team} />
        </div>
      </div>
      {dialog}
    </>
  );
}

function Members({ season, entry, editable }: { season: Season; entry: SeasonTeam; editable: boolean }) {
  const [list, setList] = useState<Card[]>(entry.members);
  const before = entry.members.find((m) => m.captain)?.id ?? null;
  const [captainId, setCaptain] = useState<number | null>(before);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useBusy();
  const changed = captainId !== before || list.map((w) => w.id).join() !== entry.members.map((w) => w.id).join();
  const save = () =>
    run(async () => {
      setError(null);
      try {
        await api(`/altan/entries/${entry.id}/members`, { method: "PUT", body: { wrestlerIds: list.map((w) => w.id), captainId, seen: entry.members.map((w) => w.id) } });
        invalidate();
        toast("Бөхчүүд хадгалагдлаа.");
      } catch (e) {
        setError(errorText(e));
      }
    });
  const remove = (id: number) => {
    setList(list.filter((w) => w.id !== id));
    if (captainId === id) setCaptain(null);
  };
  const up = (i: number) => setList([...list.slice(0, i - 1), list[i], list[i - 1], ...list.slice(i + 1)]);
  return (
    <section>
      <div className="section-head">
        <h2>
          Бөхчүүд{" "}
          <span className="muted">
            {list.length} / {season.squadSize}
          </span>
        </h2>
        {editable && (
          <button type="button" className="btn soft" onClick={() => setAdding(true)} disabled={list.length >= season.squadSize}>
            <Plus size={20} aria-hidden /> Бөх нэмэх
          </button>
        )}
      </div>
      <ul className="list">
        {list.map((w, i) => (
          <li key={w.id}>
            <Avatar photo={w.photo} size={52} />
            <div className="info">
              <strong>{w.name}</strong>
              <span>{w.title.name}</span>
            </div>
            <label className="check">
              <input type="radio" name="captain" checked={captainId === w.id} disabled={!editable} onChange={() => setCaptain(w.id)} aria-label={`${w.name}: ахлагч`} />
              Ахлагч
            </label>
            {editable && (
              <div className="row-actions">
                <button type="button" className="btn soft icon-only" disabled={i === 0} onClick={() => up(i)} aria-label={`${w.name}: дээшлүүлэх`}>
                  <ArrowUp size={20} aria-hidden />
                </button>
                <button type="button" className="btn soft no icon-only" onClick={() => remove(w.id)} aria-label={`${w.name}: хасах`}>
                  <Trash2 size={20} aria-hidden />
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {!list.length && <Empty title="Бөх хараахан алга" />}
      <FormError message={error} />
      {editable && changed && (
        <div className="swap-bar">
          <span>Өөрчлөлт хадгалагдаагүй байна</span>
          <div className="row-actions">
            <button
              type="button"
              className="btn soft"
              disabled={busy}
              onClick={() => {
                setList(entry.members);
                setCaptain(before);
                setError(null);
              }}
            >
              Болих
            </button>
            <button type="button" className="btn gold" onClick={save} disabled={busy}>
              Бөхчүүдийг хадгалах
            </button>
          </div>
        </div>
      )}
      {adding && <PickWrestler taken={list.map((w) => w.id)} onClose={() => setAdding(false)} onPick={(w) => setList([...list, w])} full={list.length >= season.squadSize} />}
    </section>
  );
}

function PickWrestler({ taken, full, onPick, onClose }: { taken: number[]; full: boolean; onPick: (w: Card) => void; onClose: () => void }) {
  const [search, setSearch] = useState("");
  const load = useFetch<Page<Wrestler>>(`/wrestlers${toQuery({ q: search, limit: 30 })}`);
  return (
    <Modal
      title="Бөх нэмэх"
      wide
      onClose={onClose}
      footer={
        <button type="button" className="btn" onClick={onClose}>
          Болсон
        </button>
      }
    >
      <SearchBox label="Нэр эсвэл аймгаар хайх" value={search} onChange={setSearch} />
      <div className="choices">
        <DataView load={load}>
          {(data) => (
            <>
              {data.items.map((w) => (
                <div key={w.id} className="choice">
                  <Avatar photo={w.photo} size={48} />
                  <span className="info">
                    <strong>{w.name}</strong>
                    <span>{[w.title.name, w.aimag].filter(Boolean).join(", ")}</span>
                  </span>
                  {taken.includes(w.id) ? (
                    <Pill>Багт байна</Pill>
                  ) : (
                    <button type="button" className="btn soft" disabled={full} onClick={() => onPick(w)} aria-label={`${w.name}: нэмэх`}>
                      Нэмэх
                    </button>
                  )}
                </div>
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

function Coaches({ entry, editable }: { entry: SeasonTeam; editable: boolean }) {
  const [editing, setEditing] = useState<Coach | "new" | null>(null);
  const [dialog, confirm] = useConfirm();
  return (
    <section className="section">
      <div className="section-head">
        <h2>Дасгалжуулагч</h2>
        {editable && entry.coaches.length < 2 && (
          <button type="button" className="btn soft" onClick={() => setEditing("new")}>
            <Plus size={20} aria-hidden /> Дасгалжуулагч нэмэх
          </button>
        )}
      </div>
      <ul className="list">
        {entry.coaches.map((c) => (
          <li key={c.id}>
            <Avatar photo={c.photo} size={52} />
            <div className="info">
              <strong>{c.name}</strong>
              <span>{[c.title, c.honored && "гавьяат"].filter(Boolean).join(", ")}</span>
            </div>
            {editable && (
              <div className="row-actions">
                <ImageButton path={`/altan/coaches/${c.id}/photo`} label={`${c.name}: зураг`} has={Boolean(c.photo)} />
                <button type="button" className="btn soft" onClick={() => setEditing(c)} aria-label={`${c.name}: засах`}>
                  Засах
                </button>
                <button
                  type="button"
                  className="btn soft no icon-only"
                  aria-label={`${c.name}: хасах`}
                  onClick={() => confirm({ title: "Дасгалжуулагчийг хасах уу?", message: c.name, confirmLabel: "Хасах", danger: true, action: () => api(`/altan/coaches/${c.id}`, { method: "DELETE" }), success: "Хаслаа." })}
                >
                  <Trash2 size={20} aria-hidden />
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {!entry.coaches.length && <p className="muted">Хараахан алга.</p>}
      {editing && <CoachModal entryId={entry.id} coach={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
      {dialog}
    </section>
  );
}

function CoachModal({ entryId, coach, onClose }: { entryId: number; coach?: Coach; onClose: () => void }) {
  const [name, setName] = useState(coach?.name ?? "");
  const [title, setTitle] = useState(coach?.title ?? "");
  const [honored, setHonored] = useState(coach?.honored ?? false);
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useBusy();
  const submit = () =>
    run(async () => {
      if (!name.trim()) return setError("Дасгалжуулагчийн нэрийг бөглөнө үү.");
      try {
        await api(coach ? `/altan/coaches/${coach.id}` : `/altan/entries/${entryId}/coaches`, { method: coach ? "PUT" : "POST", body: { name, title, honored } });
        invalidate();
        toast("Хадгаллаа.");
        onClose();
      } catch (e) {
        setError(errorText(e));
      }
    });
  return (
    <Modal title={coach ? "Дасгалжуулагч засах" : "Дасгалжуулагч нэмэх"} onClose={onClose} busy={busy} onSubmit={submit} footer={<Footer onClose={onClose} busy={busy} />}>
      <Field label="Нэр" value={name} onChange={setName} maxLength={100} />
      <Field label="Цол" value={title} onChange={setTitle} maxLength={100} />
      <label className="check" style={{ marginTop: 10 }}>
        <input type="checkbox" checked={honored} onChange={(e) => setHonored(e.target.checked)} /> Гавьяат дасгалжуулагч
      </label>
      <FormError message={error} />
    </Modal>
  );
}

function ImageButton({ path, label, has }: { path: string; label: string; has: boolean }) {
  const { busy, run } = useBusy();
  const upload = (file: File | undefined) =>
    file &&
    run(async () => {
      const body = new FormData();
      body.append("image", file);
      try {
        await api(path, { method: "POST", body });
        invalidate();
        toast("Зураг хадгалагдлаа.");
      } catch (e) {
        toast(errorText(e));
      }
    });
  return (
    <label className="btn soft file">
      <Upload size={18} aria-hidden /> {busy ? "Илгээж байна…" : has ? "Зураг солих" : "Зураг"}
      <input
        type="file"
        accept="image/jpeg,image/png,image/webp"
        aria-label={label}
        disabled={busy}
        onChange={(e) => {
          void upload(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </label>
  );
}

function TeamForm({ team }: { team: SeasonTeam["team"] }) {
  const [v, setV] = useState({ name: team.name, shortName: team.shortName, letters: team.letters, color: team.color.toLowerCase(), subtitle: team.subtitle, about: team.about });
  const [companies, setCompanies] = useState(team.companies.map((c) => ({ name: c.name, since: c.since ? String(c.since) : "" })));
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useBusy();
  const set = (key: keyof typeof v) => (value: string) => setV({ ...v, [key]: value });
  const company = (i: number, patch: Partial<(typeof companies)[number]>) => setCompanies(companies.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  const save = () =>
    run(async () => {
      setError(null);
      try {
        await api(`/altan/teams/${team.id}`, { method: "PUT", body: { ...v, companies: companies.filter((c) => c.name.trim()) } });
        invalidate();
        toast("Багийн мэдээлэл хадгалагдлаа.");
      } catch (e) {
        setError(errorText(e));
      }
    });
  return (
    <form
      className="box"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <div className="section-head">
        <h2>Багийн мэдээлэл</h2>
      </div>
      <div className="row-actions">
        <Tile team={{ ...v, logo: team.logo }} size={72} />
        <ImageButton path={`/altan/teams/${team.id}/logo`} label="Лого оруулах" has={Boolean(team.logo)} />
        {team.logo && (
          <button
            type="button"
            className="btn soft no"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                try {
                  await api(`/altan/teams/${team.id}/logo`, { method: "DELETE" });
                  invalidate();
                } catch (e) {
                  setError(errorText(e));
                }
              })
            }
          >
            Лого хасах
          </button>
        )}
      </div>
      <Field label="Нэр" value={v.name} onChange={set("name")} maxLength={60} />
      <Field label="Богино нэр" value={v.shortName} onChange={set("shortName")} maxLength={20} hint="Онооны самбарт. Хоосон бол бүтэн нэр." />
      <div className="pair">
        <Field label="2 үсэг" value={v.letters} onChange={set("letters")} maxLength={2} />
        <Field label="Өнгө" type="color" value={v.color} onChange={set("color")} />
      </div>
      <Field label="Тайлбар" value={v.subtitle} onChange={set("subtitle")} maxLength={120} />
      <TextArea label="Багийн тухай" value={v.about} onChange={set("about")} />
      <div className="field">
        <span className="label">Компани</span>
        {companies.map((c, i) => (
          <div key={i} className="company">
            <input value={c.name} onChange={(e) => company(i, { name: e.target.value })} aria-label={`${i + 1}-р компанийн нэр`} placeholder="Нэр" maxLength={80} />
            <input value={c.since} onChange={(e) => company(i, { since: e.target.value })} aria-label={`${i + 1}-р компани байгуулагдсан он`} placeholder="Он" inputMode="numeric" maxLength={4} />
            <button type="button" className="btn soft no icon-only" onClick={() => setCompanies(companies.filter((_, j) => j !== i))} aria-label={`${i + 1}-р компанийг хасах`}>
              <Trash2 size={20} aria-hidden />
            </button>
          </div>
        ))}
        <button type="button" className="btn soft" style={{ marginTop: 10, background: "#fff" }} onClick={() => setCompanies([...companies, { name: "", since: "" }])}>
          <Plus size={18} aria-hidden /> Компани нэмэх
        </button>
      </div>
      <FormError message={error} />
      <div className="form-actions">
        <button type="submit" className="btn" disabled={busy}>
          Мэдээллийг хадгалах
        </button>
      </div>
    </form>
  );
}
