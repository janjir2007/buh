"use client";

import { ArrowLeftRight } from "lucide-react";
import { useState } from "react";
import { api } from "@/lib/api";
import { errorText, useBusy } from "@/lib/hooks";
import { toast } from "@/lib/toast";
import type { Card, Match } from "@/lib/types";
import { Avatar } from "./avatar";
import { FormError } from "./modal";

// Every pair of the round, for confirm dialogs: staff always see who and which round first.
export function Pairs({ matches }: { matches: Match[] }) {
  return (
    <ol className="pairs" aria-label="Хосууд" tabIndex={0}>
      {matches.map((m) => (
        <li key={m.id}>
          <span className="no">{m.position}</span>
          <span>{m.blue ? `${m.red.name} – ${m.blue.name}` : `${m.red.name}: чөлөөтэй давна`}</span>
        </li>
      ))}
    </ol>
  );
}

// An unconfirmed draw: tap two wrestlers, then swap them.
export function DrawEditor({ tournamentId, matches, onChange }: { tournamentId: number; matches: Match[]; onChange: () => Promise<unknown> | void }) {
  const [picked, setPicked] = useState<Card[]>([]);
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useBusy();

  const tap = (c: Card) => {
    setError(null);
    setPicked((p) => (p.some((x) => x.id === c.id) ? p.filter((x) => x.id !== c.id) : [...p.slice(-1), c]));
  };
  const swap = () =>
    run(async () => {
      try {
        await api(`/tournaments/${tournamentId}/swap`, { method: "POST", body: { a: picked[0].id, b: picked[1].id } });
        toast(`${picked[0].name}, ${picked[1].name} байраа сольлоо.`);
        setPicked([]);
      } catch (e) {
        setError(errorText(e));
      }
      await onChange();
    });
  const side = (c: Card) => (
    <button type="button" key={c.id} aria-pressed={picked.some((x) => x.id === c.id)} disabled={busy} onClick={() => tap(c)}>
      <Avatar photo={c.photo} size={40} />
      <span>{c.name}</span>
    </button>
  );

  return (
    <>
      <p className="muted">Хос солих бол хоёр бөхийг дарна.</p>
      <ol className="draw">
        {matches.map((m) => (
          <li key={m.id}>
            <span className="no">{m.position}</span>
            {side(m.red)}
            {m.blue ? side(m.blue) : <span className="free">Чөлөөтэй давна</span>}
          </li>
        ))}
      </ol>
      <FormError message={error} />
      {picked.length === 2 && (
        <div className="swap-bar" role="status">
          <span>
            {picked[0].name} <ArrowLeftRight size={18} aria-label="ба" style={{ verticalAlign: "middle" }} /> {picked[1].name}
          </span>
          <button type="button" className="btn gold" onClick={swap} disabled={busy}>
            Байрыг нь солих
          </button>
        </div>
      )}
    </>
  );
}
