import { DEMO } from "@/lib/api";

export function PageView({ title, subtitle, actions, children }: { title: string; subtitle?: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <>
      <header className="top">
        <div>
          <h1>{title}</h1>
          {subtitle && <div className="muted">{subtitle}</div>}
        </div>
        {actions && <div className="actions">{actions}</div>}
      </header>
      {children}
      {DEMO && <p className="demo">Жишиг мэдээлэл, зургийг AI-аар үүсгэв</p>}
    </>
  );
}
