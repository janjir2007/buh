"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { api } from "./api";

// Every successful change bumps this, so every loaded list, count and badge reloads.
let version = 0;
const listeners = new Set<() => void>();
export function invalidate() {
  version++;
  listeners.forEach((fn) => fn());
}
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
const useVersion = () => useSyncExternalStore(subscribe, () => version, () => 0);

export const errorText = (e: unknown) => (e instanceof Error ? e.message : "Алдаа гарлаа. Дахин оролдоно уу.");

type State<T> = { key: string | null; data?: T; error?: string };

// key === null: load nothing. While a new key loads, the previous data stays visible (stale = true).
export function useLoad<T>(key: string | null, load: () => Promise<T>) {
  const v = useVersion();
  const [state, setState] = useState<State<T>>({ key: null });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (key === null) return;
    let stale = false;
    load()
      .then((data) => !stale && setState({ key, data }))
      .catch((e: unknown) => !stale && setState((s) => ({ key, data: s.key === key ? s.data : undefined, error: errorText(e) })));
    return () => {
      stale = true;
    };
    // load is rebuilt every render; key, tick and version say when to reload
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, tick, v]);

  const fresh = state.key === key;
  return {
    data: state.data,
    error: fresh ? state.error : undefined,
    loading: key !== null && !fresh,
    stale: !fresh && state.data !== undefined,
    reload: useCallback(() => setTick((t) => t + 1), []),
  };
}

// Reloads every few seconds while the page is visible. Never two requests at once, so a slow
// connection cannot pile up. On error the last data stays, with the error beside it.
export function usePoll<T>(path: string | null, ms = 5000) {
  const v = useVersion();
  const [state, setState] = useState<State<T>>({ key: null });
  const generation = useRef(0);

  const refresh = useCallback(async () => {
    if (path === null) return;
    const mine = ++generation.current;
    try {
      const data = await api<T>(path);
      if (mine === generation.current) setState({ key: path, data });
    } catch (e) {
      if (mine === generation.current) setState((s) => ({ key: path, data: s.key === path ? s.data : undefined, error: errorText(e) }));
    }
  }, [path]);

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const loop = async () => {
      if (document.visibilityState === "visible") await refresh();
      if (!stopped) timer = setTimeout(loop, ms);
    };
    void loop();
    const wake = () => document.visibilityState === "visible" && void refresh();
    window.addEventListener("online", wake);
    document.addEventListener("visibilitychange", wake);
    return () => {
      stopped = true;
      clearTimeout(timer);
      window.removeEventListener("online", wake);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [refresh, ms, v]);

  const fresh = state.key === path;
  return { data: fresh ? state.data : undefined, error: fresh ? state.error : undefined, refresh };
}

export const useFetch = <T>(path: string | null) => useLoad<T>(path, () => api<T>(path!));

// Filters, search and page live in the URL, so reload, back and shared links keep them.
export function useQueryState() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const get = useCallback((key: string) => params.get(key) ?? "", [params]);
  const set = useCallback(
    (patch: Record<string, string | number | null | undefined>, keepPage = false) => {
      const q = new URLSearchParams(params.toString());
      for (const [k, v] of Object.entries(patch)) {
        if (v === null || v === undefined || v === "") q.delete(k);
        else q.set(k, String(v));
      }
      if (!keepPage && !("page" in patch)) q.delete("page");
      const s = q.toString();
      router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
    },
    [params, pathname, router],
  );
  const page = Math.max(1, Number(params.get("page")) || 1);
  return { get, set, page, params };
}

// Runs one save at a time: a second click while saving does nothing.
export function useBusy() {
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const run = useCallback(async <T,>(work: () => Promise<T>): Promise<T | undefined> => {
    if (running.current) return undefined;
    running.current = true;
    setBusy(true);
    try {
      return await work();
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, []);
  return { busy, run };
}
