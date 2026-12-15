import type { ReactNode } from "react";
import {
  CalendarDays, CalendarRange, ClipboardCheck, GraduationCap, LayoutDashboard,
  LogOut, Settings2, Sparkles, type LucideIcon,
} from "lucide-react";
import { signOut } from "@/lib/auth/client";
import { loginEnabled } from "@/lib/atlas/gate";
import { Brand } from "./ui";

const tabs = {
  overview: { label: "Overview", icon: LayoutDashboard },
  timetable: { label: "Timetable", icon: CalendarRange },
  assignments: { label: "Assignments", icon: ClipboardCheck },
  academics: { label: "Academics", icon: GraduationCap },
  ai: { label: "AI Ops", icon: Sparkles },
  settings: { label: "Settings", icon: Settings2 },
};

export type Tab = keyof typeof tabs;

export function BoardShell({ tab, onSelect, name, focus, children }: {
  tab: Tab;
  onSelect: (tab: Tab) => void;
  name: string;
  focus: ReactNode;
  children: ReactNode;
}) {
  const now = new Date();
  const date = now.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  const weekday = now.toLocaleDateString("en-IN", { weekday: "long" });
  const navItem = (id: Tab) => {
    const { label, icon: Icon } = tabs[id];
    return (
      <button
        type="button"
        key={id}
        className={`nav-item nav-${id}`}
        aria-current={tab === id ? "page" : undefined}
        aria-label={label}
        onClick={() => {
          onSelect(id);
          window.scrollTo(0, 0);
        }}
      >
        <Icon size={20} strokeWidth={1.8} />
        <span>{label}</span>
      </button>
    );
  };
  const profile = (
    <div className="profile">
      <span className="avatar">{(name || "C").slice(0, 1).toUpperCase()}</span>
      <div className="min-w-0 flex-1">
        <div className="truncate font-medium">{name}</div>
        <div className="text-xs text-muted">Cadet</div>
      </div>
      {loginEnabled && (
        <button type="button" aria-label="Sign out" title="Sign out" onClick={() => signOut("/login")} className="icon-button">
          <LogOut size={18} />
        </button>
      )}
    </div>
  );
  return (
    <div className="board">
      <aside className="rail">
        <Brand />
        <div className="eyebrow">Workspace</div>
        <nav aria-label="Study board">
          {(Object.keys(tabs) as Tab[]).filter((key) => key !== "settings").map(navItem)}
        </nav>
        {navItem("settings")}
        {profile}
      </aside>
      <main className="board-main">
        <header className="board-header">
          <Brand />
          <h1>{tabs[tab].label}</h1>
          <div className="board-date"><CalendarDays size={16} />{weekday}, {date}</div>
          {focus}
          {navItem("settings")}
        </header>
        <div className="mobile-title">
          <h1>{tabs[tab].label}</h1>
          <span className="text-sm text-muted">{date}</span>
        </div>
        {tab === "settings" && <div className="mobile-profile">{profile}</div>}
        {children}
      </main>
    </div>
  );
}

export function Metric({ icon: Icon, title, value, detail, fraction, onClick }: {
  icon: LucideIcon;
  title: string;
  value: string | number;
  detail: string;
  fraction: number;
  onClick: () => void;
}) {
  return (
    <button type="button" className="metric panel" onClick={onClick}>
      <span className="metric-copy">
        <span>{title}</span>
        <strong>{value}</strong>
        <small>{detail}</small>
      </span>
      <span className="metric-ring" aria-hidden="true">
        <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="4">
          <circle cx="32" cy="32" r="29" opacity=".14" />
          <circle cx="32" cy="32" r="29" pathLength="100" strokeLinecap={fraction ? "round" : "butt"}
            strokeDasharray={`${Math.min(1, fraction) * 100} 100`} transform="rotate(-90 32 32)" />
        </svg>
        <Icon size={24} strokeWidth={1.8} />
      </span>
    </button>
  );
}
