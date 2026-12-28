"use client";

import { useState } from "react";
import { errorText, invalidate, useBusy } from "@/lib/hooks";
import { toast } from "@/lib/toast";
import { TextArea } from "./fields";
import { FormError, Modal } from "./modal";

// Reject or withdraw: always with a reason, because the wrestler reads it in the app.
export function ReasonModal({ title, who, label, action, success, onClose }: { title: string; who: React.ReactNode; label: string; action: (reason: string) => Promise<unknown>; success: string; onClose: () => void }) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useBusy();
  const submit = () =>
    run(async () => {
      if (!reason.trim()) return setError("Шалтгаанаа бичнэ үү.");
      try {
        await action(reason.trim());
        invalidate();
        toast(success);
        onClose();
      } catch (e) {
        setError(errorText(e));
      }
    });
  return (
    <Modal
      title={title}
      onClose={onClose}
      busy={busy}
      onSubmit={submit}
      footer={
        <>
          <button type="button" className="btn soft" onClick={onClose} disabled={busy}>
            Болих
          </button>
          <button type="submit" className="btn red" disabled={busy}>
            {busy ? "Түр хүлээнэ үү…" : label}
          </button>
        </>
      }
    >
      <div className="confirm-text">{who}</div>
      <TextArea label="Шалтгаан (бөхөд харагдана)" value={reason} onChange={setReason} />
      <FormError message={error} />
    </Modal>
  );
}
