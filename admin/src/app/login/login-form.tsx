"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { use, useEffect, useState } from "react";
import { browser } from "react-dom";
import { Field } from "@/components/fields";
import { FormError } from "@/components/modal";
import { api } from "@/lib/api";
import { setToken, takeExpired, useToken } from "@/lib/auth";
import { errorText, useBusy } from "@/lib/hooks";

const safeNext = (next: string | null) => (next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/login") ? next : "/results");

export function LoginForm() {
  use(browser("Нэвтрэлт браузерт хадгалагдана."));
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"));
  const token = useToken();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(() => (takeExpired() ? "Нэвтрэлтийн хугацаа дууссан байна. Дахин нэвтэрнэ үү." : null));
  const { busy, run } = useBusy();

  useEffect(() => {
    if (token) router.replace(next);
  }, [token, next, router]);

  const submit = () =>
    run(async () => {
      setError(null);
      if (!username.trim() || !password) return setError("Нэвтрэх нэр, нууц үгээ оруулна уу.");
      try {
        setToken((await api<{ token: string }>("/login", { method: "POST", body: { username: username.trim(), password } })).token);
      } catch (e) {
        setError(errorText(e));
        setPassword("");
      }
    });

  return (
    <div className="login">
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <div className="login-head">
          <strong>Монгол бөх</strong>
          <div>Холбооны ажилтан</div>
        </div>
        <div className="login-body">
          <h1>Нэвтрэх</h1>
          <Field label="Нэвтрэх нэр" name="username" autoComplete="username" value={username} onChange={setUsername} autoFocus />
          <Field label="Нууц үг" name="password" type="password" autoComplete="current-password" value={password} onChange={setPassword} />
          <FormError message={error} />
          <button type="submit" className="btn red big" disabled={busy}>
            {busy ? "Нэвтэрч байна…" : "Нэвтрэх"}
          </button>
        </div>
      </form>
    </div>
  );
}
