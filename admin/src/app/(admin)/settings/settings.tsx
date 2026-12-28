"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { useConfirm } from "@/components/confirm";
import { Field, SelectField, Tabs } from "@/components/fields";
import { FormError, Modal } from "@/components/modal";
import { PageView } from "@/components/page";
import { DataView, Empty, Pager, Pill } from "@/components/states";
import { api, toQuery } from "@/lib/api";
import { useAdmin } from "@/lib/auth";
import { errorText, invalidate, useBusy, useFetch, useQueryState } from "@/lib/hooks";
import { toast } from "@/lib/toast";
import type { Admin, Page, PointRule } from "@/lib/types";

export function Settings() {
  const me = useAdmin();
  const q = useQueryState();
  const tab = q.get("tab") === "points" ? "points" : "staff";
  if (me.role !== "owner") return <Empty title="Энэ хуудсыг зөвхөн эзэмшигч үзнэ" />;
  return (
    <PageView title="Тохиргоо" subtitle="Ажилтан, онооны дүрэм">
      <Tabs
        label="Тохиргооны хэсэг"
        value={tab}
        items={[
          ["staff", "Ажилтан"],
          ["points", "Онооны дүрэм"],
        ]}
        onChange={(v) => q.set({ tab: v })}
      />
      {tab === "staff" ? <Staff me={me} page={q.page} onPage={(page) => q.set({ page })} /> : <Rules />}
    </PageView>
  );
}

function Staff({ me, page, onPage }: { me: Admin; page: number; onPage: (p: number) => void }) {
  const load = useFetch<Page<Admin>>(`/admins${toQuery({ page, limit: 30 })}`);
  const [editing, setEditing] = useState<Admin | "new" | null>(null);
  const [dialog, confirm] = useConfirm();
  return (
    <section className="section">
      <div className="section-head">
        <h2>Ажилтнууд</h2>
        <button type="button" className="btn" onClick={() => setEditing("new")}>
          <Plus size={20} aria-hidden /> Ажилтан нэмэх
        </button>
      </div>
      <DataView load={load}>
        {(data) => (
          <>
            <ul className="list">
              {data.items.map((a) => (
                <li key={a.id}>
                  <div className="info">
                    <strong>{a.name}</strong>
                    <span>
                      {a.username}, {a.role === "owner" ? "эзэмшигч" : "ажилтан"}
                    </span>
                  </div>
                  {!a.active && <Pill>Идэвхгүй</Pill>}
                  <div className="row-actions">
                    <button type="button" className="btn soft" onClick={() => setEditing(a)}>
                      Засах
                    </button>
                    {a.id !== me.id && (
                      <button
                        type="button"
                        className="btn soft no"
                        onClick={() => confirm({ title: "Ажилтныг устгах уу?", message: `${a.name} (${a.username}) дахин нэвтэрч чадахгүй.`, confirmLabel: "Устгах", danger: true, action: () => api(`/admins/${a.id}`, { method: "DELETE" }), success: "Ажилтан устлаа." })}
                      >
                        Устгах
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
            <Pager data={data} onPage={onPage} />
          </>
        )}
      </DataView>
      {editing && <StaffModal admin={editing === "new" ? undefined : editing} self={editing !== "new" && editing.id === me.id} onClose={() => setEditing(null)} />}
      {dialog}
    </section>
  );
}

function StaffModal({ admin, self, onClose }: { admin?: Admin; self: boolean; onClose: () => void }) {
  const [name, setName] = useState(admin?.name ?? "");
  const [username, setUsername] = useState(admin?.username ?? "");
  const [role, setRole] = useState<string>(admin?.role ?? "staff");
  const [active, setActive] = useState(admin?.active ?? true);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useBusy();
  const submit = () =>
    run(async () => {
      if (!name.trim() || !username.trim() || (!admin && !password)) return setError("Нэр, нэвтрэх нэр, нууц үгийг бөглөнө үү.");
      const body = { name: name.trim(), username: username.trim(), ...(!self && { role, active }), ...(password && { password }) };
      try {
        await api(admin ? `/admins/${admin.id}` : "/admins", { method: admin ? "PUT" : "POST", body });
        invalidate();
        toast("Хадгаллаа.");
        onClose();
      } catch (e) {
        setError(errorText(e));
      }
    });
  return (
    <Modal
      title={admin ? "Ажилтан засах" : "Ажилтан нэмэх"}
      onClose={onClose}
      busy={busy}
      onSubmit={submit}
      footer={
        <>
          <button type="button" className="btn soft" onClick={onClose} disabled={busy}>
            Болих
          </button>
          <button type="submit" className="btn red" disabled={busy}>
            Хадгалах
          </button>
        </>
      }
    >
      <Field label="Нэр" value={name} onChange={setName} />
      <Field label="Нэвтрэх нэр" value={username} onChange={setUsername} autoComplete="off" />
      {/* Own password: only through "Нууц үг солих", which asks for the current one */}
      {!self && <Field label={admin ? "Шинэ нууц үг (солих бол)" : "Нууц үг"} type="password" autoComplete="new-password" value={password} onChange={setPassword} hint="8–72 тэмдэгт." />}
      {!self && (
        <>
          <SelectField
            label="Эрх"
            value={role}
            onChange={setRole}
            options={[
              ["staff", "Ажилтан: дүн, хүсэлт, тэмцээн"],
              ["owner", "Эзэмшигч: бүгд"],
            ]}
          />
          <label className="check" style={{ marginTop: 12 }}>
            <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Нэвтрэх эрхтэй
          </label>
        </>
      )}
      <FormError message={error} />
    </Modal>
  );
}

function Rules() {
  const load = useFetch<PointRule[]>("/point-rules");
  const [editing, setEditing] = useState<PointRule | "new" | null>(null);
  return (
    <section className="section">
      <div className="section-head">
        <h2>Онооны дүрэм</h2>
        <button type="button" className="btn" onClick={() => setEditing("new")}>
          <Plus size={20} aria-hidden /> Дүрэм нэмэх
        </button>
      </div>
      <p className="muted">Өөрчлөлт зөвхөн дараа дуусах тэмцээнд үйлчилнэ. Бичигдсэн оноо хэвээр үлдэнэ.</p>
      <DataView load={load}>
        {(rules) => (
          <ul className="list">
            {rules.map((r) => (
              <li key={r.id}>
                <div className="info">
                  <strong>{r.name}</strong>
                  <span>
                    {r.firstPaidRound}-р даваанаас, нэмэгдэл {r.participationBonus}
                    {r.byeCounts ? ", чөлөөтэй давсныг тооцно" : ""}
                  </span>
                  <div>
                    Нийт оноо:{" "}
                    {Object.entries(r.totalByRoundsWon)
                      .map(([n, p]) => `${n}-р даваа ${p}`)
                      .join(", ")}
                  </div>
                </div>
                <button type="button" className="btn soft" onClick={() => setEditing(r)}>
                  Засах
                </button>
              </li>
            ))}
          </ul>
        )}
      </DataView>
      {editing && <RuleModal rule={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
    </section>
  );
}

const ROUNDS = Array.from({ length: 10 }, (_, i) => String(i + 1));

function RuleModal({ rule, onClose }: { rule?: PointRule; onClose: () => void }) {
  const [name, setName] = useState(rule?.name ?? "");
  const [bonus, setBonus] = useState(String(rule?.participationBonus ?? 0));
  const [first, setFirst] = useState(String(rule?.firstPaidRound ?? 1));
  const [byeCounts, setByeCounts] = useState(rule?.byeCounts ?? true);
  const [points, setPoints] = useState<Record<string, string>>(() => Object.fromEntries(ROUNDS.map((r) => [r, String(rule?.pointsByRoundsWon[r] ?? "")])));
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useBusy();
  const submit = () =>
    run(async () => {
      const filled = Object.entries(points).filter(([, v]) => v.trim());
      if (!name.trim() || !filled.length) return setError("Нэр, дор хаяж нэг давааны оноог бөглөнө үү.");
      const body = { name: name.trim(), participationBonus: Number(bonus), firstPaidRound: Number(first), byeCounts, pointsByRoundsWon: Object.fromEntries(filled.map(([r, v]) => [r, Number(v)])) };
      try {
        await api(rule ? `/point-rules/${rule.id}` : "/point-rules", { method: rule ? "PUT" : "POST", body });
        invalidate();
        toast("Хадгаллаа.");
        onClose();
      } catch (e) {
        setError(errorText(e));
      }
    });
  return (
    <Modal
      title={rule ? "Онооны дүрэм засах" : "Онооны дүрэм нэмэх"}
      wide
      onClose={onClose}
      busy={busy}
      onSubmit={submit}
      footer={
        <>
          <button type="button" className="btn soft" onClick={onClose} disabled={busy}>
            Болих
          </button>
          <button type="submit" className="btn red" disabled={busy}>
            Хадгалах
          </button>
        </>
      }
    >
      <Field label="Нэр" value={name} onChange={setName} />
      <div className="pair">
        <Field label="Оролцооны нэмэгдэл" type="number" value={bonus} onChange={setBonus} />
        <Field label="Оноо өгч эхлэх даваа" type="number" value={first} onChange={setFirst} />
      </div>
      <p className="label" style={{ marginTop: 20 }}>
        Давсан давааны оноо
      </p>
      <div className="pair" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))" }}>
        {ROUNDS.map((r) => (
          <Field key={r} label={`${r}-р даваа`} type="number" value={points[r]} onChange={(v) => setPoints((p) => ({ ...p, [r]: v }))} />
        ))}
      </div>
      <label className="check" style={{ marginTop: 12 }}>
        <input type="checkbox" checked={byeCounts} onChange={(e) => setByeCounts(e.target.checked)} /> Чөлөөтэй давсныг давсан даваанд тооцох
      </label>
      <FormError message={error} />
    </Modal>
  );
}
