"use client";

import { Search } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

type Base = { label: string; value: string; onChange: (v: string) => void; required?: boolean; disabled?: boolean; hint?: string };

export function Field({ label, value, onChange, required, disabled, hint, ...input }: Base & Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange" | "value">) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} value={value} onChange={(e) => onChange(e.target.value)} required={required} disabled={disabled} aria-describedby={hint ? `${id}-h` : undefined} {...input} />
      {hint && (
        <p className="hint" id={`${id}-h`}>
          {hint}
        </p>
      )}
    </div>
  );
}

export function SelectField({ label, value, onChange, disabled, options, ...rest }: Base & { options: [string, string][]; "data-autofocus"?: boolean }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} disabled={disabled} data-autofocus={rest["data-autofocus"]}>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </select>
    </div>
  );
}

export function TextArea({ label, value, onChange }: Base) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <textarea id={id} value={value} onChange={(e) => onChange(e.target.value)} rows={3} data-autofocus maxLength={500} />
    </div>
  );
}

// Typing waits a moment before it searches.
export function SearchBox({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  const [text, setText] = useState(value);
  const [synced, setSynced] = useState(value);
  const latest = useRef(onChange);
  useEffect(() => {
    latest.current = onChange;
  });
  if (value !== synced) {
    setSynced(value);
    setText(value);
  }
  useEffect(() => {
    if (text.trim() === value) return;
    const t = setTimeout(() => latest.current(text.trim()), 300);
    return () => clearTimeout(t);
  }, [text, value]);
  return (
    <label className="search">
      <Search size={20} aria-hidden />
      <input type="search" value={text} aria-label={label} placeholder={label} onChange={(e) => setText(e.target.value)} />
    </label>
  );
}

export function Tabs<T extends string>({ value, onChange, items, label }: { value: T; onChange: (v: T) => void; items: [T, string][]; label: string }) {
  return (
    <div className="tabs" role="group" aria-label={label}>
      {items.map(([key, name]) => (
        <button key={key} type="button" aria-pressed={key === value} onClick={() => onChange(key)}>
          {name}
        </button>
      ))}
    </div>
  );
}
