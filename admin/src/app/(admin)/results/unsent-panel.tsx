"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError } from "@/lib/api";
import { errorText, useBusy } from "@/lib/hooks";
import { toast } from "@/lib/toast";
import { checkUnsent, dropUnsent, postResult, type Unsent, winnerName } from "@/lib/unsent";

// One result that did not reach the server. It is only ever sent when staff press the button,
// and only after the match has been loaded again.
export function UnsentPanel({ item, onDone }: { item: Unsent; onDone: () => Promise<void> }) {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useBusy();

  const check = useCallback(async () => {
    try {
      setReady((await checkUnsent(item)) === "ready");
      return true;
    } catch {
      setReady(false);
      return false;
    }
  }, [item]);

  // Until the connection is back: try to load the match every few seconds
  useEffect(() => {
    if (item.outcome || ready) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const loop = async () => {
      const reached = await check();
      if (!stopped && !reached) timer = setTimeout(loop, 4000);
    };
    void loop();
    const online = () => {
      clearTimeout(timer);
      void loop();
    };
    window.addEventListener("online", online);
    return () => {
      stopped = true;
      clearTimeout(timer);
      window.removeEventListener("online", online);
    };
  }, [check, ready, item.outcome]);

  const resend = () =>
    run(async () => {
      setError(null);
      try {
        // Changed while the question was on the screen? checkUnsent then stores what happened.
        if ((await checkUnsent(item)) !== "ready") return onDone();
        await postResult(item);
        dropUnsent(item.matchId);
        toast(`Дүн орлоо: ${winnerName(item)} ялсан.`);
      } catch (e) {
        if (e instanceof ApiError && e.unknown) setReady(false);
        else if (e instanceof ApiError && e.status === 409) await check();
        else setError(errorText(e));
      }
      await onDone();
    });

  const names = `${item.red.name} – ${item.blue.name}`;
  const where = `${item.tournament}, ${item.round}-р даваа`;

  if (item.outcome) {
    return (
      <section className="unsent info" role="alert">
        <h2>Барилдаан өөрчлөгдсөн байна</h2>
        <div>
          {where}: {names}
        </div>
        <p>{item.outcome}</p>
        <div className="row-actions">
          <button type="button" className="btn" onClick={() => dropUnsent(item.matchId)}>
            Ойлголоо
          </button>
        </div>
      </section>
    );
  }
  return (
    <section className="unsent" role="alert">
      <h2>Дүн илгээгдээгүй</h2>
      <div>
        {where}: <strong>{names}</strong>
      </div>
      <div>
        Таны сонгосон ялагч: <strong>{winnerName(item)}</strong>
      </div>
      <p>{ready ? "Холболт сэргэлээ. Барилдаан өөрчлөгдөөгүй байна. Шалгаад дахин илгээнэ үү." : "Серверт хүрэхгүй байна. Сонголт тань энэ төхөөрөмжид хадгалагдсан, өөрөө илгээгдэхгүй."}</p>
      {error && <p>{error}</p>}
      <div className="row-actions">
        <button type="button" className="btn gold" onClick={resend} disabled={!ready || busy}>
          Дахин илгээх
        </button>
        <button type="button" className="btn soft" onClick={() => dropUnsent(item.matchId)} disabled={busy}>
          Устгах
        </button>
      </div>
    </section>
  );
}
