"use client";

import { AlertTriangle, ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import type { Page } from "@/lib/types";

export function Loading({ label = "Ачаалж байна…" }: { label?: string }) {
  return (
    <div className="state" role="status" aria-live="polite">
      <span className="spinner" aria-hidden />
      {label}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="state">
      <strong>{title}</strong>
      {children}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="state error" role="alert">
      <AlertTriangle size={26} aria-hidden />
      <div>{message}</div>
      <button type="button" className="btn soft" onClick={onRetry}>
        <RefreshCw size={18} aria-hidden /> Дахин оролдох
      </button>
    </div>
  );
}

type Loaded<T> = { data?: T; error?: string; reload: () => void };

// Loading, error (with retry) or the content. Old data stays on screen while new data loads.
export function DataView<T>({ load, children }: { load: Loaded<T>; children: (data: T) => React.ReactNode }) {
  if (load.error) return <ErrorState message={load.error} onRetry={load.reload} />;
  if (load.data === undefined) return <Loading />;
  return <>{children(load.data)}</>;
}

export function Pager({ data, onPage }: { data: Page<unknown>; onPage: (page: number) => void }) {
  if (data.pages <= 1) return null;
  return (
    <nav className="pager" aria-label="Хуудаслалт">
      <button type="button" className="btn soft" disabled={data.page <= 1} onClick={() => onPage(data.page - 1)}>
        <ChevronLeft size={18} aria-hidden /> Өмнөх
      </button>
      <span aria-current="page">
        {data.page} / {data.pages}
      </span>
      <button type="button" className="btn soft" disabled={data.page >= data.pages} onClick={() => onPage(data.page + 1)}>
        Дараах <ChevronRight size={18} aria-hidden />
      </button>
    </nav>
  );
}

export function Pill({ tone = "gray", children }: { tone?: "gray" | "red" | "gold" | "blue"; children: React.ReactNode }) {
  return <span className={`pill ${tone}`}>{children}</span>;
}
