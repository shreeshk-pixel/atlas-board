import type { ReactNode } from "react";
import {
  CalendarDays, CalendarRange, ClipboardCheck, GraduationCap, LayoutDashboard,
  LogOut, Settings2, Sparkles,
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
  const hour = now.getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const first = name.trim().split(/\s+/)[0];
  const title = tab === "overview" && first ? <>{greeting}, <span>{first}</span></> : tabs[tab].label;
  const navItem = (id: Tab) => {
    const { label, icon: Icon } = tabs[id];
    return (
      <button
        type="button"
        key={id}
        className={`nav-item nav-${id}`}
        aria-current={tab === id ? "page" : undefined}
        aria-label={label}
        onClick={() => onSelect(id)}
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
        <div className="rail-art" aria-hidden="true" />
        {navItem("settings")}
        {profile}
      </aside>
      <main className="board-main">
        <header className="board-header">
          <Brand />
          <h1>{title}</h1>
          <div className="board-date"><CalendarDays size={16} />{weekday}, {date}</div>
          {focus}
          {navItem("settings")}
        </header>
        <div className={tab === "overview" ? "mobile-title welcome" : "mobile-title"}>
          <h1>{title}</h1>
          <span className="text-sm text-muted">{date}</span>
        </div>
        {tab === "settings" && <div className="mobile-profile">{profile}</div>}
        <div className="screen" key={tab}>{children}</div>
      </main>
    </div>
  );
}
