"use client";

import { CirclePlay, KeyRound, LogOut, Medal, Plus, Settings, Trophy, User, Users } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { use, useEffect, useState } from "react";
import { browser } from "react-dom";
import { api } from "@/lib/api";
import { AdminContext, clearToken, setToken, useToken } from "@/lib/auth";
import { errorText, useBusy, useFetch, useLoad } from "@/lib/hooks";
import { toast } from "@/lib/toast";
import type { Admin, Counts } from "@/lib/types";
import { useUnsent } from "@/lib/unsent";
import { Field } from "./fields";
import { FormError, Modal } from "./modal";
import { ErrorState, Loading } from "./states";

const NAV = [
  { href: "/results", label: "Дүн оруулах", Icon: CirclePlay },
  { href: "/requests", label: "Хүсэлтүүд", Icon: User, count: true },
  { href: "/tournaments/new", label: "Шинэ тэмцээн", Icon: Plus },
  { href: "/tournaments", label: "Тэмцээнүүд", Icon: Trophy },
  { href: "/altan", label: "Алтан цом", Icon: Medal },
  { href: "/wrestlers", label: "Бөхчүүд", Icon: Users },
  { href: "/settings", label: "Тохиргоо", Icon: Settings, owner: true },
];

export function Shell({ children }: { children: React.ReactNode }) {
  use(browser("Админы нэвтрэлт браузерт хадгалагдана."));
  const token = useToken();
  const router = useRouter();
  const me = useLoad(token ? `me:${token}` : null, () => api<Admin>("/me"));

  useEffect(() => {
    if (token) return;
    const here = window.location.pathname + window.location.search;
    router.replace(here === "/" || here.startsWith("/login") ? "/login" : `/login?next=${encodeURIComponent(here)}`);
  }, [token, router]);

  if (!token) return <FullScreen><Loading label="Нэвтрэх хуудас руу шилжиж байна…" /></FullScreen>;
  if (me.error && !me.data) return <FullScreen><ErrorState message={me.error} onRetry={me.reload} /></FullScreen>;
  if (!me.data) return <FullScreen><Loading /></FullScreen>;

  return (
    <AdminContext value={me.data}>
      <div className="shell">
        <Sidebar admin={me.data} />
        <main className="main" id="main">
          <UnsentNotice />
          {children}
        </main>
      </div>
    </AdminContext>
  );
}

export function FullScreen({ children }: { children: React.ReactNode }) {
  return <div className="fullscreen">{children}</div>;
}

// Дүн оруулах хуудаснаас гарсан ч илгээгдээгүй дүнг мартахгүй
function UnsentNotice() {
  const pathname = usePathname();
  const counts = { "/results": useUnsent("match").length, "/altan": useUnsent("bout").length };
  return Object.entries(counts).map(
    ([href, count]) =>
      count > 0 &&
      pathname !== href && (
        <Link key={href} href={href} className="unsent-link" role="alert">
          {href === "/altan" ? "Алтан цомын илгээгдээгүй" : "Илгээгдээгүй"} дүн байна ({count}). Дарж шалгана уу.
        </Link>
      ),
  );
}

function Sidebar({ admin }: { admin: Admin }) {
  const pathname = usePathname();
  const counts = useFetch<Counts>("/requests/counts").data;
  const [pwOpen, setPwOpen] = useState(false);
  // Хамгийн урт таарсан хаяг: /tournaments/new дээр "Тэмцээнүүд" биш "Шинэ тэмцээн" тодорно
  const active = NAV.filter((n) => pathname === n.href || pathname.startsWith(`${n.href}/`)).sort((a, b) => b.href.length - a.href.length)[0]?.href;

  return (
    <aside className="sidebar">
      <div className="brand">
        <strong>Монгол бөх</strong>
        <div>Холбооны ажилтан</div>
      </div>
      <nav className="nav" aria-label="Админ цэс">
        {NAV.filter((n) => !n.owner || admin.role === "owner").map(({ href, label, Icon, count }) => (
          <Link key={href} href={href} aria-current={active === href ? "page" : undefined}>
            <Icon size={22} aria-hidden />
            <span className="nav-label">{label}</span>
            {count && counts && counts.total > 0 && (
              <span className="nav-count" aria-label={`${counts.total} хүлээгдэж буй`}>
                {counts.total}
              </span>
            )}
          </Link>
        ))}
      </nav>
      <div className="side-foot">
        <div className="who">
          <strong>{admin.name}</strong>
          <div>{admin.role === "owner" ? "Эзэмшигч" : "Ажилтан"}</div>
        </div>
        <button type="button" onClick={() => setPwOpen(true)}>
          <KeyRound size={20} aria-hidden /> Нууц үг солих
        </button>
        <button
          type="button"
          onClick={() => {
            clearToken();
            toast("Системээс гарлаа.");
          }}
        >
          <LogOut size={20} aria-hidden /> Гарах
        </button>
      </div>
      {pwOpen && <PasswordModal onClose={() => setPwOpen(false)} />}
    </aside>
  );
}

function PasswordModal({ onClose }: { onClose: () => void }) {
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useBusy();

  const submit = () =>
    run(async () => {
      if (!current) return setError("Одоогийн нууц үгээ оруулна уу.");
      if (password.length < 8 || password.length > 72) return setError("Шинэ нууц үг 8–72 тэмдэгт байна.");
      if (password !== repeat) return setError("Шинэ нууц үг давталттайгаа таарахгүй байна.");
      try {
        setToken((await api<{ token: string }>("/me/password", { method: "POST", body: { current, password } })).token);
        toast("Нууц үг солигдлоо. Бусад төхөөрөмж гарсан.");
        onClose();
      } catch (e) {
        setError(errorText(e));
      }
    });

  return (
    <Modal
      title="Нууц үг солих"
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
      <Field label="Одоогийн нууц үг" type="password" autoComplete="current-password" value={current} onChange={setCurrent} />
      <Field label="Шинэ нууц үг (8–72 тэмдэгт)" type="password" autoComplete="new-password" value={password} onChange={setPassword} />
      <Field label="Шинэ нууц үг давтах" type="password" autoComplete="new-password" value={repeat} onChange={setRepeat} />
      <FormError message={error} />
    </Modal>
  );
}
