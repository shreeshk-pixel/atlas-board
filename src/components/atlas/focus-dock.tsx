import { formatFocus } from "@/lib/atlas/activity";
import * as Dialog from "@radix-ui/react-dialog";
import { Pause, Play, Square, Timer, X } from "lucide-react";
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { advanceFocus, pauseFocus, resumeFocus, setFocusAuto, setFocusStudy, startFocus, stopFocus } from "@/lib/atlas/server";

type Course = { id: string; name: string };
type Assignment = { id: string; title: string; subject: string; done: boolean };

export type FocusActive = {
  id: string;
  preset: string;
  focusMin: number;
  breakMin: number;
  courseId: string | null;
  assignmentId: string | null;
  objective: string;
  label: string;
  phase: "focus" | "break";
  status: "running" | "paused";
  phaseEndsAt: number | null;
  remainingMs: number | null;
  focusMs: number;
  autoBreak: boolean;
  goal: string;
  tried: boolean;
  gap: boolean;
  again: boolean;
};

export type FocusRecent = {
  id: string;
  label: string;
  subject: string;
  focusMs: number;
  status: string;
  preset: string;
  startedAt: string | null;
  endedAt: string | null;
  goal: string;
};

const PRESETS = [
  { id: "short", label: "Short", focus: 15, brk: 3 },
  { id: "classic", label: "Classic", focus: 25, brk: 5 },
  { id: "deep", label: "Deep work", focus: 50, brk: 10 },
  { id: "extended", label: "Extended", focus: 90, brk: 15 },
  { id: "custom", label: "Custom", focus: 25, brk: 5 },
] as const;

function readFlag(key: string, fallback: boolean) {
  if (typeof window === "undefined") return fallback;
  const value = localStorage.getItem(key);
  if (value === "1") return true;
  if (value === "0") return false;
  return fallback;
}

function clock(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

const PRESET_LABEL: Record<string, string> = {
  short: "Short",
  classic: "Classic",
  deep: "Deep work",
  extended: "Extended",
  custom: "Custom",
};

function stamp(iso: string | null) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Kolkata",
  });
}

function statusWord(status: string) {
  if (status === "interrupted") return "stopped early";
  if (status === "cancelled") return "cancelled";
  return "finished";
}

function remainingOf(active: FocusActive, now: number) {
  if (active.status === "paused") return Math.max(0, active.remainingMs ?? 0);
  return Math.max(0, (active.phaseEndsAt ?? now) - now);
}

export type FocusControl = { prepare: (assignment: string) => void };

export function FocusDock({
  ref,
  courses,
  assignments,
  active,
  recent,
  onChange,
}: {
  ref: Ref<FocusControl>;
  courses: Course[];
  assignments: Assignment[];
  active: FocusActive | null;
  recent: FocusRecent[];
  onChange: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [preset, setPreset] = useState<(typeof PRESETS)[number]["id"]>("classic");
  const [focusMin, setFocusMin] = useState(25);
  const [breakMin, setBreakMin] = useState(5);
  const [courseId, setCourseId] = useState("");
  const [assignmentId, setAssignmentId] = useState("");
  const [objective, setObjective] = useState("");
  const [goal, setGoal] = useState("");
  const [tried, setTried] = useState(false);
  const [gap, setGap] = useState(false);
  const [again, setAgain] = useState(false);
  const [autoBreak, setAutoBreak] = useState(true);
  const [notify, setNotify] = useState(false);
  const [ambient, setAmbient] = useState(false);
  const [quiet, setQuiet] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState("");
  const onChangeRef = useRef(onChange);
  const advancing = useRef(false);
  const audioStop = useRef<(() => void) | null>(null);
  onChangeRef.current = onChange;

  useEffect(() => {
    setAutoBreak(readFlag("atlas-focus-auto", true));
    setNotify(readFlag("atlas-focus-notify", false));
    setAmbient(readFlag("atlas-focus-ambient", false));
    setQuiet(readFlag("atlas-focus-quiet", false));
  }, []);

  useEffect(() => {
    if (active) setAutoBreak(active.autoBreak);
  }, [active]);

  const synced = useRef<string | null>(null);
  useEffect(() => {
    if (!active) {
      if (synced.current) {
        setTried(false);
        setGap(false);
        setAgain(false);
      }
      synced.current = null;
      return;
    }
    if (synced.current === active.id) return;
    synced.current = active.id;
    setGoal(active.goal);
    setTried(active.tried);
    setGap(active.gap);
    setAgain(active.again);
  }, [active]);

  const running = active?.status === "running";
  useEffect(() => {
    if (!running) return;
    let id = 0;
    const tick = () => {
      setNow(Date.now());
      id = window.setTimeout(tick, 200);
    };
    id = window.setTimeout(tick, 200);
    const wake = () => setNow(Date.now());
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("focus", wake);
    return () => {
      window.clearTimeout(id);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("focus", wake);
    };
  }, [running, active?.id, active?.phaseEndsAt]);

  useEffect(() => {
    if (!active || active.status !== "running" || (active.phaseEndsAt ?? 0) > Date.now()) return;
    if (advancing.current) return;
    advancing.current = true;
    advanceFocus()
      .then((result) => {
        if (
          result.notice &&
          readFlag("atlas-focus-notify", false) &&
          typeof Notification !== "undefined" &&
          Notification.permission === "granted"
        ) {
          new Notification(result.notice);
        }
        onChangeRef.current();
      })
      .catch(() => undefined)
      .finally(() => {
        advancing.current = false;
      });
  }, [active, now]);

  const playingTone = ambient && running && active?.phase === "focus";
  useEffect(() => {
    audioStop.current?.();
    audioStop.current = null;
    if (!playingTone) return;
    const context = new AudioContext();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = "sine";
    oscillator.frequency.value = 110;
    gain.gain.value = 0.012;
    oscillator.connect(gain).connect(context.destination);
    oscillator.start();
    audioStop.current = () => {
      oscillator.stop();
      void context.close();
    };
    return () => {
      audioStop.current?.();
      audioStop.current = null;
    };
  }, [playingTone, active?.id]);

  function saveFlag(key: string, value: boolean) {
    localStorage.setItem(key, value ? "1" : "0");
  }

  function saveStudy(next: { goal: string; tried: boolean; gap: boolean; again: boolean }) {
    if (!active) return;
    void run(() => setFocusStudy({ data: next }));
  }

  async function run(action: () => Promise<{ ok: boolean; error?: string }>) {
    setError("");
    try {
      const result = await action();
      if (!result.ok) {
        setError(result.error || "Could not update the timer.");
        return;
      }
      onChange();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the timer.");
    }
  }

  const remaining = active ? remainingOf(active, now) : 0;
  const duration = active ? (active.phase === "focus" ? active.focusMin : active.breakMin) * 60000 : 0;
  const timeLeft = duration ? Math.min(100, (remaining / duration) * 100) : 0;
  const namedCourses = courses.filter((row) => row.name.trim());
  const openAssignments = assignments.filter((row) => !row.done && row.title.trim() && row.title !== "New assignment");
  useImperativeHandle(ref, () => ({
    prepare(id) {
      if (!active) {
        setCourseId("");
        setObjective("");
        setAssignmentId(id);
      }
      setOpen(true);
    },
  }));
  const quietScreen = Boolean(quiet && active && active.phase === "focus" && active.status === "running");
  const study = { goal, tried, gap, again };

  const studyList = (
    <div className="space-y-1 border-t border-border pt-3">
      <div className="text-xs tracking-[0.16em] text-muted uppercase">Self-test</div>
      <label className="block text-xs tracking-[0.14em] text-muted uppercase">
        Able to
        <input
          className="control mt-2"
          value={goal}
          placeholder="One specific thing."
          onChange={(event) => setGoal(event.target.value)}
          onBlur={() => saveStudy(study)}
        />
      </label>
      {(
        [
          ["Tried it before looking", tried, setTried, "tried"],
          ["Opened notes only for what I could not do", gap, setGap, "gap"],
          ["Tested it a second way", again, setAgain, "again"],
        ] as const
      ).map(([label, checked, setChecked, key]) => (
        <label key={key} className="flex min-h-11 items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={checked}
            onChange={(event) => {
              const next = event.target.checked;
              setChecked(next);
              saveStudy({ ...study, [key]: next });
            }}
          />
          {label}
        </label>
      ))}
    </div>
  );

  const body = (
    <div className="space-y-4">
      {active ? (
        <>
          <div className="text-center">
            <div className="clock-face mx-auto grid size-48 place-items-center text-primary">
              <svg viewBox="0 0 100 100" className="col-start-1 row-start-1 w-full" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="50" cy="50" r="47" opacity=".12" />
                <circle cx="50" cy="50" r="47" pathLength="100" strokeDasharray={`${timeLeft} 100`}
                  strokeLinecap="round" transform="rotate(-90 50 50)" />
              </svg>
              <div className="col-start-1 row-start-1">
                <div className="text-xs font-semibold tracking-widest uppercase">
                  {active.phase === "break" ? "Break" : "Focus"}{active.status === "paused" ? " · Paused" : ""}
                </div>
                <div className="font-display text-[2.7rem] font-semibold tracking-tight text-fg tabular-nums">{clock(remaining)}</div>
              </div>
            </div>
            <p className="mt-3 font-medium">{active.label}</p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {active.status === "running" ? (
              <button type="button" className="action primary" onClick={() => run(pauseFocus)}>
                <Pause size={16} /> Pause
              </button>
            ) : (
              <button type="button" className="action primary" onClick={() => run(resumeFocus)}>
                <Play size={16} /> Resume
              </button>
            )}
            <button type="button" className="action" onClick={() => run(stopFocus)}>
              <Square size={15} /> Stop
            </button>
          </div>
          {studyList}
        </>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2">
            {PRESETS.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={preset === item.id}
                onClick={() => setPreset(item.id)}
                className={`min-h-11 border px-1 text-sm last:col-span-2 ${preset === item.id ? "border-primary text-primary bg-primary/10" : "border-border text-muted"}`}
              >
                {item.label}{item.id !== "custom" ? ` · ${item.focus} min` : ""}
              </button>
            ))}
          </div>
          <p className="text-sm text-muted">
            {preset === "custom"
              ? "Set both lengths."
              : `${PRESETS.find((item) => item.id === preset)?.focus} min focus, ${PRESETS.find((item) => item.id === preset)?.brk} min break.`}
          </p>
          {preset === "custom" ? (
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs tracking-[0.14em] text-muted uppercase">
                Focus
                <input className="control mt-2" type="number" min={1} max={180} value={focusMin} onChange={(event) => setFocusMin(Number(event.target.value))} />
              </label>
              <label className="block text-xs tracking-[0.14em] text-muted uppercase">
                Break
                <input className="control mt-2" type="number" min={1} max={60} value={breakMin} onChange={(event) => setBreakMin(Number(event.target.value))} />
              </label>
            </div>
          ) : null}
          <label className="block text-xs tracking-[0.14em] text-muted uppercase">
            Course
            <select className="control mt-2" value={courseId} onChange={(event) => setCourseId(event.target.value)}>
              <option value="">None</option>
              {namedCourses.map((row) => (
                <option key={row.id} value={row.id}>{row.name}</option>
              ))}
            </select>
          </label>
          <label className="block text-xs tracking-[0.14em] text-muted uppercase">
            Assignment
            <select className="control mt-2" value={assignmentId} onChange={(event) => setAssignmentId(event.target.value)}>
              <option value="">None</option>
              {openAssignments.map((row) => (
                <option key={row.id} value={row.id}>{row.title}</option>
              ))}
            </select>
          </label>
          <label className="block text-xs tracking-[0.14em] text-muted uppercase">
            Topic
            <input className="control mt-2" value={objective} placeholder="Optional. A topic or an objective." onChange={(event) => setObjective(event.target.value)} />
          </label>
          {recent[0] ? (
            <button
              type="button"
              className="text-left text-sm text-muted"
              onClick={() => setObjective(recent[0].label)}
            >
              Last recorded · {recent[0].label}
            </button>
          ) : null}
          <button
            type="button"
            className="action primary w-full"
            onClick={() =>
              run(async () => {
                const result = await startFocus({
                  data: { preset, focusMin, breakMin, courseId, assignmentId, objective, autoBreak, goal, tried, gap, again },
                });
                if (result.ok) setOpen(true);
                return result;
              })
            }
          >
            <Play size={16} /> Start
          </button>
          {studyList}
        </>
      )}
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={autoBreak}
          onChange={(event) => {
            const next = event.target.checked;
            setAutoBreak(next);
            saveFlag("atlas-focus-auto", next);
            if (active) void run(() => setFocusAuto({ data: next }));
          }}
        />
        Start the break when focus ends
      </label>
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={notify}
          onChange={(event) => {
            const next = event.target.checked;
            setNotify(next);
            saveFlag("atlas-focus-notify", next);
            if (next && typeof Notification !== "undefined" && Notification.permission === "default") void Notification.requestPermission();
          }}
        />
        Notify when a phase ends
      </label>
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={ambient}
          onChange={(event) => {
            setAmbient(event.target.checked);
            saveFlag("atlas-focus-ambient", event.target.checked);
          }}
        />
        Quiet tone during focus
      </label>
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={quiet}
          onChange={(event) => {
            setQuiet(event.target.checked);
            saveFlag("atlas-focus-quiet", event.target.checked);
          }}
        />
        Hide the board during focus
      </label>
      {error ? <p className="text-sm">{error}</p> : null}
      {recent.length > 0 ? (
        <div className="space-y-1 border-t border-border pt-3">
          {recent.slice(0, 6).map((row) => {
            const start = stamp(row.startedAt);
            const end = stamp(row.endedAt);
            const when = start && end ? `${start}–${end}` : start || end;
            return (
              <p key={row.id} className="text-sm text-muted">
                {when ? `${when} · ` : ""}
                {PRESET_LABEL[row.preset] ?? row.preset} · {row.subject && row.subject !== row.label ? `${row.subject} · ` : ""}
                {row.label} · {formatFocus(row.focusMs)} · {statusWord(row.status)}
                {row.goal ? <span className="block">{row.goal}</span> : null}
              </p>
            );
          })}
        </div>
      ) : null}
    </div>
  );

  if (quietScreen && active) {
    return (
      <Dialog.Root open>
        <Dialog.Portal>
          <Dialog.Content aria-describedby={undefined} className="quiet-mode fixed inset-0 z-50 flex flex-col justify-between overflow-y-auto bg-bg px-6 py-6 text-fg">
            <div className="flex items-center justify-between text-xs tracking-[0.22em] text-muted uppercase">
              <Dialog.Title>Focus</Dialog.Title>
              <button type="button" className="min-h-11 text-fg" onClick={() => { setQuiet(false); saveFlag("atlas-focus-quiet", false); }}>
                Board
              </button>
            </div>
            <div className="mx-auto w-full max-w-xl">
              <div className="text-7xl font-medium tabular-nums tracking-tight text-primary">{clock(remaining)}</div>
              <div className="focus-line mt-4" />
              <p className="mt-4 text-lg">{active.label}</p>
              <div className="mt-6 flex gap-2">
                <button type="button" className="action primary" onClick={() => run(pauseFocus)}>Pause</button>
                <button type="button" className="action" onClick={() => run(stopFocus)}>Stop</button>
              </div>
              <div className="mt-8">{studyList}</div>
            </div>
            <div />
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    );
  }

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger className="focus-button">
        <Timer size={18} />
        {active ? `${active.phase === "break" ? "Break" : "Focus"} ${clock(remaining)}` : "Focus"}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/55 backdrop-blur-sm" />
        <Dialog.Content
          className="focus-sheet fixed inset-y-0 right-0 z-50 w-full max-w-md overflow-y-auto overscroll-contain border-l border-border bg-surface px-5 pb-8 shadow-2xl"
          aria-describedby={undefined}
        >
          <div className="sticky top-0 z-10 mb-5 flex items-center justify-between border-b border-border bg-surface py-3">
            <Dialog.Title className="flex items-center gap-2 text-xl font-semibold">
              <Timer className="text-primary" /> Focus timer
            </Dialog.Title>
            <Dialog.Close className="icon-button" aria-label="Close focus timer"><X size={20} /></Dialog.Close>
          </div>
          {body}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
