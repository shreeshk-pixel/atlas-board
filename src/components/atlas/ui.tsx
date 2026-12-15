import { useState, type ReactNode } from "react";
import { Eye, EyeOff, LockKeyhole } from "lucide-react";

export const inputClass = "control";

export function Brand() {
  return <span className="brand"><img src="/favicon.svg" alt="" width="34" height="34" />ATLAS</span>;
}

export function LoadingBoard() {
  return (
    <main className="grid min-h-screen place-items-center" role="status" aria-label="Opening ATLAS">
      <div>
        <Brand />
        <div className="focus-line mt-5" />
      </div>
    </main>
  );
}

export function AccessLayout({ children }: { children: ReactNode }) {
  return (
    <main className="access">
      <div className="vista"><Brand /></div>
      <div className="access-body">{children}</div>
    </main>
  );
}

export function PasswordField({ label, value, onChange, create = false }: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  create?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Field label={label}>
        <span className="icon-field">
          <LockKeyhole size={17} />
          <input
            className="control pr-12"
            placeholder={label}
            type={visible ? "text" : "password"}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            autoComplete={create ? "new-password" : "current-password"}
            required
          />
        </span>
      </Field>
      <button
        type="button"
        className="icon-button absolute bottom-1 right-1"
        aria-label={visible ? "Hide password" : "Show password"}
        onClick={() => setVisible(!visible)}
      >
        {visible ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-2">
      <span className="text-sm font-medium">{label}</span>
      {children}
    </label>
  );
}

export function PrimaryButton({
  ariaLabel,
  children,
  type = "button",
  disabled,
  onClick,
}: {
  children: ReactNode;
  ariaLabel?: string;
  type?: "button" | "submit";
  disabled?: boolean;
  onClick?: () => void;
}) {
  return (
    <button
      type={type}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={onClick}
      className="action primary"
    >
      {children}
    </button>
  );
}

export function GhostButton({
  children,
  disabled,
  onClick,
  tone = "default",
}: {
  children: ReactNode;
  disabled?: boolean;
  onClick?: () => void;
  tone?: "default" | "accent";
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`action ${tone === "accent" ? "danger" : ""}`}
    >
      {children}
    </button>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <section className={`panel p-4 sm:p-5 ${className}`}>
      {children}
    </section>
  );
}

export function Notice({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="notice">{children}</p>
  );
}

export function Mark({ kicker, title }: { kicker: string; title: string }) {
  return (
    <div>
      <div className="eyebrow">{kicker}</div>
      <h1 className="mt-2 text-4xl font-semibold tracking-tight">{title}</h1>
    </div>
  );
}
