import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity, ArrowRight, ArrowUpRight, CalendarDays, CalendarPlus, Check, Circle, CircleCheck,
  ChevronLeft, ChevronRight, ChevronDown, Clock3, FileUp, GraduationCap, KeyRound,
  ListChecks, Minus, NotebookPen, Orbit, Pencil, Play, Plus, Send, Sparkles, Trash2, X,
} from "lucide-react";
import { BoardShell, type Tab } from "./board-shell";
import {
  addAssignment,
  addCourse,
  askAtlas,
  clearChat,
  deleteAssignment,
  deleteCourse,
  deleteSubject,
  importAcademics,
  importTimetable,
  loadBoard,
  makeStudyPlan,
  markAskOpened,
  noteAsk,
  saveAiPrefs,
  saveSubject,
  setAttendance as saveAttendance,
  setPulseEnabled,
  summarizeNotes,
  updateAssignment,
  updateCourse,
} from "@/lib/atlas/server";
import { Card, Field, GhostButton, Notice, PrimaryButton, inputClass } from "./ui";
import { AcademicOrbit, FocusWeek } from "./telemetry";
import { formatFocus, type Activity as FocusActivity } from "@/lib/atlas/activity";
import { FocusDock, type FocusControl, type FocusActive, type FocusRecent } from "./focus-dock";

type ClassRow = { id: string; day: string; time: string; subject: string; room: string };
type CountRow = { subject: string; attended: number; held: number };
type SubjectGroup = {
  key: string;
  name: string;
  days: string[];
  attended: number;
  held: number;
};
type Assignment = { id: string; title: string; subject: string; due: string; done: boolean };
type Course = { id: string; name: string; credits: number; grade: string };
type Chat = { id: string; role: string; content: string };
type AttendanceMark = { classId: string; day: string; status: "present" | "absent" | "none" };
type PendingFile = {
  id: string;
  name: string;
  kind: "text" | "image" | "file";
  text?: string;
  mime?: string;
  data?: string;
};
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function groupSubjects(classes: ClassRow[], counts: CountRow[]): SubjectGroup[] {
  const order: string[] = [];
  const map = new Map<string, SubjectGroup>();
  for (const row of classes) {
    const name = row.subject.trim();
    const key = name.toLowerCase();
    if (!key) continue;
    let group = map.get(key);
    if (!group) {
      const count = counts.find((item) => item.subject.trim().toLowerCase() === key);
      group = {
        key,
        name,
        days: [],
        attended: count?.attended ?? 0,
        held: count?.held ?? 0,
      };
      map.set(key, group);
      order.push(key);
    }
    if (!group.days.includes(row.day)) group.days.push(row.day);
  }
  for (const group of map.values()) {
    group.days.sort((a, b) => DAYS.indexOf(a) - DAYS.indexOf(b));
  }
  return order.map((key) => map.get(key)!);
}

function subjectsOn(rows: ClassRow[], dayName: string) {
  const seen = new Set<string>();
  const out: ClassRow[] = [];
  for (const row of rows) {
    if (row.day !== dayName || !row.subject.trim()) continue;
    const key = row.subject.trim().toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(row);
  }
  return out.sort((a, b) => a.subject.localeCompare(b.subject));
}

function slotStatus(ids: string[], day: string, marks: AttendanceMark[]) {
  const statuses = marks.filter((mark) => ids.includes(mark.classId) && mark.day === day).map((mark) => mark.status);
  if (statuses.includes("present")) return "present" as const;
  if (statuses.includes("absent")) return "absent" as const;
  if (statuses.includes("none")) return "none" as const;
  return undefined;
}

function readCount(raw: string) {
  const text = raw.trim();
  if (!text) return null;
  if (!/^\d+$/.test(text) || Number(text) > 999) throw new Error("Attended and taken have to be whole numbers.");
  return Number(text);
}

function DayPicks({ days, onToggle }: { days: string[]; onToggle: (day: string) => void }) {
  return (
    <div className="day-picks">
      {DAYS.map((day) => (
        <button
          key={day}
          type="button"
          onClick={() => onToggle(day)}
          aria-pressed={days.includes(day)}
        >
          {day}
        </button>
      ))}
    </div>
  );
}

function SubjectCard({
  group,
  onSave,
  onDelete,
}: {
  group: SubjectGroup;
  onSave: (previous: string, subject: string, days: string[], attended: string, held: string) => Promise<void>;
  onDelete: (name: string) => Promise<void>;
}) {
  const [name, setName] = useState(group.name);
  const [attended, setAttended] = useState(String(group.attended));
  const [held, setHeld] = useState(String(group.held));
  useEffect(() => {
    setName(group.name);
    setAttended(String(group.attended));
    setHeld(String(group.held));
  }, [group.name, group.attended, group.held]);
  return (
    <Card className="subject-card space-y-3">
      <div className="flex items-center gap-3">
        <span className="subject-initial">{group.name.slice(0, 1).toUpperCase()}</span>
        <input
          className={inputClass}
          value={name}
          aria-label="Subject"
          onChange={(event) => setName(event.target.value)}
          onBlur={() => void onSave(group.name, name, group.days, attended, held)}
        />
        <button
          type="button"
          aria-label="Delete subject"
          className="inline-flex min-h-11 min-w-11 items-center justify-center text-muted hover:text-fg"
          onClick={() => void onDelete(group.name)}
        >
          <Trash2 className="size-4" />
        </button>
      </div>
      <div className="subject-rate">
        <span>Attendance</span>
        <div><i style={{ width: group.held ? `${100 * group.attended / group.held}%` : 0 }} /></div>
        {group.held ? `${Math.round(100 * group.attended / group.held)}%` : "—"}
      </div>
      <DayPicks
        days={group.days}
        onToggle={(day) => {
          const next = group.days.includes(day) ? group.days.filter((item) => item !== day) : [...group.days, day];
          void onSave(group.name, name, next, attended, held);
        }}
      />
      <div className="grid grid-cols-2 gap-3">
        <label className="block space-y-1">
          <span className="text-sm font-medium text-muted">Attended</span>
          <input
            className={inputClass}
            type="number"
            min={0}
            value={attended}
            onChange={(event) => setAttended(event.target.value)}
            onBlur={() => void onSave(group.name, name, group.days, attended, held)}
          />
        </label>
        <label className="block space-y-1">
          <span className="text-sm font-medium text-muted">Taken</span>
          <input
            className={inputClass}
            type="number"
            min={0}
            value={held}
            onChange={(event) => setHeld(event.target.value)}
            onBlur={() => void onSave(group.name, name, group.days, attended, held)}
          />
        </label>
      </div>
    </Card>
  );
}
const GRADES = ["S", "A", "B", "C", "D", "E", "F"];
const POINTS: Record<string, number> = { S: 10, A: 9, B: 8, C: 7, D: 6, E: 5, F: 0 };

const FILE_ACCEPT =
  ".pdf,.xls,.xlsx,.xlsm,.ppt,.pptx,.pptm,.doc,.docx,.txt,.md,.csv,.png,.jpg,.jpeg,.webp,.gif,image/*,application/pdf";

function cgpa(courses: Course[]) {
  let points = 0;
  let credits = 0;
  for (const course of courses) {
    if (!course.name.trim() || !(course.grade in POINTS)) continue;
    points += (POINTS[course.grade] ?? 0) * course.credits;
    credits += course.credits;
  }
  if (!credits) return "—";
  return (points / credits).toFixed(2);
}

function daysUntil(due: string) {
  const [year, month, day] = due.split("-").map(Number);
  const target = new Date(year, (month || 1) - 1, day || 1);
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target.getTime() - start.getTime()) / 86400000);
}

function minutesUntil(time: string) {
  const [hour, minute] = time.split(":").map(Number);
  const now = new Date();
  return hour * 60 + minute - (now.getHours() * 60 + now.getMinutes());
}

type PulseMark = { refId: string; kind: string; label: string };

function clockMinutes(time: string) {
  const [hour, minute] = time.split(":").map(Number);
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return null;
  return hour * 60 + minute;
}

function ambientLine(rows: ClassRow[], assignments: Assignment[]) {
  const times = rows
    .map((row) => ({ time: row.time, mins: clockMinutes(row.time) }))
    .filter((row): row is { time: string; mins: number } => row.mins !== null)
    .sort((a, b) => a.mins - b.mins);
  const dueSoon = assignments.some((row) => !row.done && row.title.trim() && daysUntil(row.due) <= 0);
  if (times.length >= 4 && dueSoon) return "A full day. Something is also due.";
  for (let index = 0; index < times.length - 1; index++) {
    if (times[index + 1].mins - times[index].mins >= 50) {
      return `Between the ${times[index].time} and the ${times[index + 1].time}.`;
    }
  }
  if (times.length > 0 && times.length <= 2 && !dueSoon) return "A light day.";
  return null;
}

function continuityLine(assignments: Assignment[], thing: string) {
  const open = assignments
    .filter((row) => !row.done && row.title.trim() && row.title !== "New assignment" && row.title !== thing)
    .sort((a, b) => a.due.localeCompare(b.due));
  return open[0] ? `${open[0].title} is still open.` : null;
}

type Brief = { kicker: string; line: string; detail: string; cta: string; tab: Tab; thing: string };

function makeBrief(classes: ClassRow[], assignments: Assignment[], courses: Course[]): Brief {
  const open = assignments
    .filter((row) => !row.done && row.title.trim())
    .slice()
    .sort((a, b) => a.due.localeCompare(b.due));
  const late = open.find((row) => daysUntil(row.due) < 0);
  if (late) {
    const days = Math.abs(daysUntil(late.due));
    return {
      kicker: "Late",
      line: late.title,
      detail: `${days === 1 ? "One day" : `${days} days`} past due.`,
      cta: "View assignments",
      tab: "assignments",
      thing: late.title,
    };
  }
  const soon = open.find((row) => daysUntil(row.due) <= 1);
  if (soon) {
    const today = daysUntil(soon.due) === 0;
    return {
      kicker: today ? "Due today" : "Due tomorrow",
      line: soon.title,
      detail: [soon.subject, labelIso(soon.due)].filter(Boolean).join(" · "),
      cta: "View assignments",
      tab: "assignments",
      thing: soon.title,
    };
  }
  const upcoming = open[0];
  if (upcoming && daysUntil(upcoming.due) <= 4) {
    const days = daysUntil(upcoming.due);
    return {
      kicker: "Coming up",
      line: upcoming.title,
      detail: `${days} days until submission.`,
      cta: "View assignments",
      tab: "assignments",
      thing: upcoming.title,
    };
  }
  const todayName = new Date().toLocaleDateString("en-US", { weekday: "short" }).slice(0, 3);
  const todayClasses = classes
    .filter((row) => row.day === todayName && row.subject.trim())
    .slice()
    .sort((a, b) => a.time.localeCompare(b.time));
  const nextClass = todayClasses.find((row) => minutesUntil(row.time) >= -20);
  if (nextClass) {
    const mins = minutesUntil(nextClass.time);
    const when = mins > 60 ? `in ${Math.round(mins / 60)} hours` : mins > 0 ? `in ${mins} minutes` : "now";
    return {
      kicker: "Next class",
      line: nextClass.subject,
      detail: [nextClass.time, when, nextClass.room].filter(Boolean).join(" · "),
      cta: "See today",
      tab: "timetable",
      thing: nextClass.subject,
    };
  }
  if (todayClasses.length > 0) {
    const weak = courses
      .filter((row) => row.name.trim())
      .slice()
      .sort((a, b) => (POINTS[a.grade] ?? 0) - (POINTS[b.grade] ?? 0))[0];
    return {
      kicker: "After class",
      line: "Time to review.",
      detail: weak
        ? `Review ${weak.name} for 40 minutes.`
        : "Pick a subject to review for 40 minutes.",
      cta: "Open academics",
      tab: "academics",
      thing: weak ? weak.name : "an unfinished day",
    };
  }
  if (open[0]) {
    return {
      kicker: "Still open",
      line: open[0].title,
      detail: "Start with one small part of this assignment.",
      cta: "View assignments",
      tab: "assignments",
      thing: open[0].title,
    };
  }
  return {
    kicker: "Daily brief",
    line: "Your day is clear.",
    detail: "Add a class to your timetable or set a deadline.",
    cta: "Add a class",
    tab: "timetable",
    thing: "an empty board",
  };
}

function skipSentence(day: string, label: string) {
  const [year, month, date] = day.split("-").map(Number);
  const then = new Date(year, (month || 1) - 1, date || 1);
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.max(1, Math.round((start.getTime() - then.getTime()) / 86400000));
  const when = days === 1 ? "Yesterday" : `${days} days ago`;
  return `From your last brief · ${when.toLowerCase()} · ${label}`;
}

function kolkataToday() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function shiftIso(iso: string, delta: number) {
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(year, (month || 1) - 1, day || 1));
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

function weekdayOf(iso: string) {
  const [year, month, day] = iso.split("-").map(Number);
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][
    new Date(Date.UTC(year, (month || 1) - 1, day || 1)).getUTCDay()
  ];
}

function labelIso(iso: string, includeWeekday = true) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year, (month || 1) - 1, day || 1)).toLocaleDateString("en-IN", {
    weekday: includeWeekday ? "short" : undefined,
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

function Deadline({ row }: { row: Assignment }) {
  const days = daysUntil(row.due);
  const tone = row.done ? "finished" : days < 0 ? "late" : days <= 1 ? "soon" : "";
  const date = days === 0 ? "Today" : days === 1 ? "Tomorrow" : labelIso(row.due, false);
  return (
    <time dateTime={row.due} className={tone} title={row.due}>
      {row.done ? "Done" : date}
    </time>
  );
}

function visibleChat(content: string) {
  return content.split("\n\n<<atlas-files>>\n")[0];
}

function readUpload(file: File) {
  const name = file.name || "file";
  const ext = name.includes(".") ? (name.split(".").pop()?.toLowerCase() ?? "") : "";
  const id = crypto.randomUUID();
  if (file.type.startsWith("image/") || ["png", "jpg", "jpeg", "webp", "gif"].includes(ext)) {
    return resizeImage(file).then((data) => ({ id, name, kind: "image" as const, mime: "image/jpeg", data }));
  }
  if (file.type.startsWith("text/") || ["txt", "md", "csv", "json", "log"].includes(ext)) {
    return file.text().then((text) => {
      if (text.length > 80000) throw new Error(`${name} is too long. Split it.`);
      return { id, name, kind: "text" as const, text };
    });
  }
  if (file.size > 2_200_000) throw new Error(`${name} is too large. Keep it under 2 MB.`);
  return new Promise<PendingFile>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Could not read ${name}`));
    reader.onload = () =>
      resolve({
        id,
        name,
        kind: "file",
        mime: file.type || "application/octet-stream",
        data: String(reader.result),
      });
    reader.readAsDataURL(file);
  });
}

function resizeImage(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read that photo"));
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const max = 1400;
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("Could not read that photo"));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.72));
      };
      img.onerror = () => reject(new Error("Could not read that photo"));
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function CadetApp({ displayName }: { displayName: string }) {
  const [taskFilter, setTaskFilter] = useState<"All" | "Open" | "Completed">("All");
  const [editing, setEditing] = useState<string | null>(null);
  const [weekday, setWeekday] = useState("All");
  const [tab, setTab] = useState<Tab>("overview");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [chat, setChat] = useState<Chat[]>([]);
  const [endpoint, setEndpoint] = useState("https://openrouter.ai/api/v1");
  const [model, setModel] = useState("openai/gpt-4o-mini");
  const [apiKey, setApiKey] = useState("");
  const [clearKey, setClearKey] = useState(false);
  const [hasPersonal, setHasPersonal] = useState(false);
  const [personalHint, setPersonalHint] = useState<string | null>(null);
  const [sharedAvailable, setSharedAvailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notes, setNotes] = useState("");
  const [summary, setSummary] = useState("");
  const [planDays, setPlanDays] = useState(7);
  const [planUntil, setPlanUntil] = useState("");
  const [topics, setTopics] = useState<string[]>([]);
  const [topicDraft, setTopicDraft] = useState("");
  const [plan, setPlan] = useState("");
  const questionInput = useRef<HTMLInputElement>(null);
  const [question, setQuestion] = useState("");
  const [chatFiles, setChatFiles] = useState<PendingFile[]>([]);
  const [noteFiles, setNoteFiles] = useState<PendingFile[]>([]);
  const [attendance, setAttendanceRows] = useState<AttendanceMark[]>([]);
  const [counts, setCounts] = useState<CountRow[]>([]);
  const [attendDay, setAttendDay] = useState(kolkataToday);
  const [draftSubject, setDraftSubject] = useState("");
  const [draftDays, setDraftDays] = useState<string[]>([]);
  const [draftAttended, setDraftAttended] = useState("");
  const [draftHeld, setDraftHeld] = useState("");
  const [timetableText, setTimetableText] = useState("");
  const [timetableFiles, setTimetableFiles] = useState<PendingFile[]>([]);
  const [academicsText, setAcademicsText] = useState("");
  const [academicsImage, setAcademicsImage] = useState<string | null>(null);
  const [skipped, setSkipped] = useState<{ day: string; label: string; tab: string } | null>(null);
  const [pulseOn, setPulseOn] = useState(true);
  const [marks, setMarks] = useState<PulseMark[]>([]);
  const focus = useRef<FocusControl>(null);
  const [activity, setActivity] = useState<FocusActivity | null>(null);
  const [focusActive, setFocusActive] = useState<FocusActive | null>(null);
  const [focusRecent, setFocusRecent] = useState<FocusRecent[]>([]);
  const [focusTotals, setFocusTotals] = useState<{ label: string; focusMs: number }[]>([]);

  async function refresh() {
    const board = await loadBoard();
    setClasses(board.classes);
    setAssignments(board.assignments);
    setCourses(board.courses);
    setChat(board.chat);
    setEndpoint(board.ai.endpoint);
    setModel(board.ai.model);
    setHasPersonal(board.ai.hasPersonal);
    setPersonalHint(board.ai.personalHint);
    setSharedAvailable(board.ai.sharedAvailable);
    setSkipped(board.skipped);
    setPulseOn(board.pulse.enabled);
    setMarks(board.pulse.marks);
    setFocusActive(board.focus.active);
    setActivity(board.activity);
    setFocusRecent(board.focus.recent);
    setFocusTotals(board.focus.totals);
    setAttendanceRows(board.attendance);
    setCounts(board.counts);
  }

  useEffect(() => {
    refresh()
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load"))
      .finally(() => setLoading(false));
  }, []);

  const today = new Date().toLocaleDateString("en-US", { weekday: "short" });
  const todayClasses = subjectsOn(classes, today.slice(0, 3));
  const upcoming = useMemo(
    () =>
      assignments
        .filter((row) => !row.done)
        .slice()
        .sort((a, b) => a.due.localeCompare(b.due))
        .slice(0, 4),
    [assignments],
  );
  const score = cgpa(courses);
  const brief = useMemo(() => makeBrief(classes, assignments, courses), [classes, assignments, courses]);
  const ambient = pulseOn ? ambientLine(todayClasses, assignments) : null;
  const continuity = pulseOn ? continuityLine(assignments, brief.thing) : null;
  const focusGap = (() => {
    if (!pulseOn || focusTotals.length < 2) return null;
    const sorted = [...focusTotals].sort((a, b) => a.focusMs - b.focusMs);
    const low = sorted[0];
    const high = sorted[sorted.length - 1];
    if (low.focusMs * 2 >= high.focusMs) return null;
    return `${low.label} has less recorded time than ${high.label}.`;
  })();
  const subjectGroups = groupSubjects(classes, counts);
  const attendClasses = subjectsOn(classes, weekdayOf(attendDay));
  const dayPresent = attendClasses.filter((row) => {
    const ids = classes
      .filter((item) => item.day === row.day && item.subject.trim().toLowerCase() === row.subject.trim().toLowerCase())
      .map((item) => item.id);
    return slotStatus(ids, attendDay, attendance) === "present";
  }).length;
  const dayAbsent = attendClasses.filter((row) => {
    const ids = classes
      .filter((item) => item.day === row.day && item.subject.trim().toLowerCase() === row.subject.trim().toLowerCase())
      .map((item) => item.id);
    return slotStatus(ids, attendDay, attendance) === "absent";
  }).length;
  const totalAttended = subjectGroups.reduce((sum, row) => sum + row.attended, 0);
  const totalHeld = subjectGroups.reduce((sum, row) => sum + row.held, 0);
  function markAttendance(classId: string, status: "present" | "absent" | "none") {
    const row = classes.find((item) => item.id === classId);
    if (!row) return;
    const ids = classes
      .filter((item) => item.day === row.day && item.subject.trim().toLowerCase() === row.subject.trim().toLowerCase())
      .map((item) => item.id);
    const current = slotStatus(ids, attendDay, attendance);
    const next = current === status ? "clear" : status;
    setAttendanceRows((rows) => {
      const rest = rows.filter((item) => !(ids.includes(item.classId) && item.day === attendDay));
      return next === "clear"
        ? rest
        : [...rest, ...ids.map((id) => ({ classId: id, day: attendDay, status: next }))];
    });
    void saveAttendance({ data: { classId, day: attendDay, status: next } })
      .then((result) => {
        if (!result.ok) {
          setError(result.error);
          return;
        }
        setCounts((rows) => {
          const key = result.subject.trim().toLowerCase();
          const rest = rows.filter((item) => item.subject.trim().toLowerCase() !== key);
          return [...rest, { subject: result.subject, attended: result.attended, held: result.held }];
        });
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not save attendance"));
  }

  async function commitSubject(
    previous: string,
    subject: string,
    days: string[],
    attendedRaw: string,
    heldRaw: string,
  ) {
    const subjectName = subject.trim();
    if (!subjectName) throw new Error("Name the subject.");
    if (!days.length) throw new Error("Pick at least one day.");
    const attended = readCount(attendedRaw);
    const held = readCount(heldRaw);
    const result = await saveSubject({ data: { previous, subject: subjectName, days, attended, held } });
    if (!result.ok) throw new Error(result.error);
    await refresh();
  }

  async function addUploads(
    list: File[],
    current: PendingFile[],
    set: (files: PendingFile[]) => void,
  ) {
    if (!list.length) return;
    const next = [...current];
    for (const file of list) {
      if (next.length >= 4) throw new Error("Attach up to 4 files.");
      next.push(await readUpload(file));
    }
    set(next);
  }

  async function sendChat() {
    const prompt = question.trim();
    const files = chatFiles.map(({ name, kind, text, mime, data }) => ({ name, kind, text, mime, data }));
    if (!prompt && files.length === 0) return;
    setQuestion("");
    setChatFiles([]);
    const result = await askAtlas({ data: { prompt, files } });
    if (!result.ok) {
      setError(result.error);
      setQuestion(prompt);
      setChatFiles(chatFiles);
      return;
    }
    const visible = [prompt, files.length ? `Attached: ${files.map((file) => file.name).join(", ")}` : ""]
      .filter(Boolean)
      .join("\n\n");
    setChat((rows) => [
      ...rows,
      { id: crypto.randomUUID(), role: "user", content: visible },
      { id: crypto.randomUUID(), role: "assistant", content: result.reply },
    ]);
  }

  function addTopic() {
    const topic = topicDraft.trim();
    if (!topic) return;
    setTopics((rows) => (rows.length >= 24 ? rows : [...rows, topic.slice(0, 160)]));
    setTopicDraft("");
  }

  function keepMark(kind: string, refId: string, label: string) {
    const clean = label.trim();
    if (!clean || clean === "New assignment") return;
    setMarks((rows) =>
      rows.some((row) => row.kind === kind && row.refId === refId)
        ? rows.map((row) => (row.kind === kind && row.refId === refId ? { ...row, label: clean } : row))
        : [...rows, { refId, kind, label: clean }],
    );
  }

  useEffect(() => {
    if (loading) return;
    void noteAsk({ data: { refKey: `${brief.tab}:${brief.thing}`, label: brief.thing, tab: brief.tab } });
  }, [loading, brief.tab, brief.thing]);

  useEffect(() => {
    if (loading) return;
    if (tab !== "timetable" && tab !== "assignments" && tab !== "academics") return;
    setSkipped((row) => (row && row.tab === tab ? null : row));
    void markAskOpened({ data: { tab } });
  }, [loading, tab]);

  async function run(action: () => Promise<unknown>) {
    setError("");
    setBusy(true);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something failed");
    } finally {
      setBusy(false);
    }
  }

  function navigate(tab: Tab) {
    setTaskFilter("All");
    setWeekday("All");
    setEditing(null);
    setTab(tab);
    window.scrollTo(0, 0);
  }

  const priority = brief.tab === "assignments" && brief.thing !== "New assignment"
    ? upcoming.find((row) => row.title === brief.thing)
    : null;
  const filteredTasks = assignments.filter((row) => taskFilter === "All" || row.done === (taskFilter === "Completed"));
  const visibleGroups = subjectGroups.filter((group) => weekday === "All" || group.days.includes(weekday));
  const doneCount = assignments.filter((row) => row.done).length;
  const courseCount = courses.filter((course) => course.name.trim()).length;
  const todayFocus = pulseOn
    ? focusTotals.find((entry) => todayClasses.some((row) => row.subject.toLowerCase() === entry.label.toLowerCase()))
    : null;

  return (
    <BoardShell
      name={displayName}
      tab={tab}
      onSelect={navigate}
      focus={
        <FocusDock
          ref={focus}
          courses={courses}
          assignments={assignments}
          active={focusActive}
          recent={focusRecent}
          onChange={() => {
            refresh().catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load"));
          }}
        />
      }
    >
      {error ? <Notice>{error}</Notice> : null}
      {loading ? <p className="text-muted" role="status">Loading your board…</p> : null}

      {!loading && tab === "overview" ? (
        <div className="overview">
          <section className="brief">
            <div>
              <div className="eyebrow"><Orbit size={16} /> {brief.kicker}</div>
              <h2>{brief.line}</h2>
              <p>{brief.detail}</p>
              <div className="brief-actions">
                {priority && !focusActive ? (
                  <>
                    <PrimaryButton onClick={() => focus.current?.prepare(priority.id)}>
                      <Play size={15} fill="currentColor" /> Focus on this
                    </PrimaryButton>
                    <button type="button" className="brief-link" onClick={() => navigate(brief.tab)}>
                      Assignments <ArrowUpRight size={16} />
                    </button>
                  </>
                ) : (
                  <PrimaryButton onClick={() => navigate(brief.tab)}>
                    {brief.cta} <ArrowRight size={17} />
                  </PrimaryButton>
                )}
              </div>
            </div>
          </section>
          {skipped ? <p className="text-sm text-muted">{skipSentence(skipped.day, skipped.label)}</p> : null}

          <div className={pulseOn && activity ? "instruments" : "instruments single"}>
            <AcademicOrbit
              navigate={navigate}
              metrics={[
                {
                  label: "CGPA", value: score, fraction: Number(score) / 10 || 0, tab: "academics",
                  detail: `Academics · ${courseCount} course${courseCount === 1 ? "" : "s"}`,
                },
                {
                  label: "Attendance", value: totalHeld ? `${Math.round((100 * totalAttended) / totalHeld)}%` : "—",
                  fraction: totalHeld ? totalAttended / totalHeld : 0, tab: "timetable",
                  detail: `Timetable · ${totalAttended} of ${totalHeld} classes`,
                },
                {
                  label: "Assignments", value: assignments.length ? `${doneCount}/${assignments.length}` : "—",
                  fraction: assignments.length ? doneCount / assignments.length : 0, tab: "assignments",
                  detail: `Assignments · ${assignments.length - doneCount} open`,
                },
              ]}
            />
            {pulseOn && activity && <FocusWeek activity={activity} />}
          </div>

          <div className="daily-grid">
            <Card>
              <div className="panel-heading">
                <h2><CalendarDays size={20} />Attendance</h2>
                <div className="day-controls">
                  <button type="button" aria-label="Previous day" onClick={() => setAttendDay((day) => shiftIso(day, -1))}>
                    <ChevronLeft size={17} />
                  </button>
                  <button type="button" onClick={() => setAttendDay(kolkataToday())}>Today</button>
                  <button type="button" aria-label="Next day" onClick={() => setAttendDay((day) => shiftIso(day, 1))}>
                    <ChevronRight size={17} />
                  </button>
                </div>
              </div>
              <div className="attendance-date">
                <span>{labelIso(attendDay)}</span>
                {dayPresent || dayAbsent ? <span>{dayPresent} present · {dayAbsent} absent</span> : null}
              </div>
              {attendClasses.length === 0 ? (
                <div className="empty">
                  <CalendarPlus />
                  <p>{subjectGroups.length ? "No classes scheduled for this day." : "Your timetable is empty."}</p>
                  <button type="button" onClick={() => navigate("timetable")}>Open timetable <ArrowRight size={15} /></button>
                </div>
              ) : (
                attendClasses.map((row) => {
                  const key = row.subject.trim().toLowerCase();
                  const ids = classes
                    .filter((item) => item.day === row.day && item.subject.trim().toLowerCase() === key)
                    .map((item) => item.id);
                  const status = slotStatus(ids, attendDay, attendance);
                  const tally = subjectGroups.find((item) => item.key === key);
                  return (
                    <div key={key} className="attendance-row">
                      <div>
                        <p className="font-medium">{row.subject}</p>
                        <p className="text-xs text-muted">{tally?.attended ?? 0} of {tally?.held ?? 0} attended</p>
                      </div>
                      <div className="mark-options" role="group" aria-label={row.subject}>
                        {([
                          ["present", "Present", Check],
                          ["absent", "Absent", X],
                          ["none", "No class", Minus],
                        ] as const).map(([value, label, Icon]) => (
                          <button
                            key={value}
                            type="button"
                            onClick={() => markAttendance(row.id, value)}
                            aria-pressed={status === value}
                            className={value}
                          >
                            <Icon size={14} /> {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })
              )}
              {attendDay === kolkataToday() && ambient ? <p className="mt-3 text-sm text-muted">{ambient}</p> : null}
              {attendDay === kolkataToday() && todayFocus ? (
                <p className="mt-2 text-sm text-muted">{todayFocus.label} · {formatFocus(todayFocus.focusMs)} recorded</p>
              ) : null}
            </Card>

            <Card className="deadlines">
              <div className="panel-heading">
                <h2><Clock3 size={20} />Due next</h2>
                <button type="button" onClick={() => navigate("assignments")} className="text-link">
                  View all <ArrowUpRight size={15} />
                </button>
              </div>
              {upcoming.length === 0 ? (
                <div className="empty">
                  <ListChecks />
                  <p>No open assignments.</p>
                  <button type="button" onClick={() => navigate("assignments")}>Open assignments <ArrowRight size={15} /></button>
                </div>
              ) : (
                upcoming.map((row) => {
                  const recorded = pulseOn
                    ? focusTotals.find((item) => {
                        const key = item.label.trim().toLowerCase();
                        return key === row.subject.trim().toLowerCase() || key === row.title.trim().toLowerCase();
                      })
                    : null;
                  return (
                    <button type="button" key={row.id} className="deadline" onClick={() => navigate("assignments")}>
                      <span>
                        <span className="font-medium">{row.title || "Untitled assignment"}</span>
                        <span className="block text-xs text-muted">
                          {[row.subject, recorded && formatFocus(recorded.focusMs)].filter(Boolean).join(" · ")}
                        </span>
                      </span>
                      <Deadline row={row} />
                    </button>
                  );
                })
              )}
            </Card>
          </div>

          {pulseOn && (marks.length > 0 || focusTotals.length > 0 || continuity) ? (
            <Card className="space-y-3">
              <div className="panel-heading"><h2><Activity size={20} />Semester pulse</h2></div>
              {marks.length > 0 && (
                <ul className="flex gap-2 overflow-x-auto pb-2" aria-label="Semester activity">
                  {marks.map((mark) => (
                    <li key={`${mark.kind}:${mark.refId}`} className="flex shrink-0 items-center gap-2 rounded-lg bg-surface-2 px-3 py-2 text-sm">
                      {mark.kind === "assignment_done" ? (
                        <CircleCheck size={16} className="text-mint" aria-label="Completed" />
                      ) : mark.kind === "grade_set" ? (
                        <GraduationCap size={16} className="text-accent" aria-label="Graded" />
                      ) : (
                        <Activity size={16} className="text-primary" />
                      )}
                      {mark.label}
                    </li>
                  ))}
                </ul>
              )}
              {focusTotals.slice(0, 4).map((row) => (
                <div key={row.label} className="subject-rate">
                  <p>{row.label}</p>
                  <div><i style={{ width: `${100 * row.focusMs / focusTotals[0].focusMs}%` }} /></div>
                  {formatFocus(row.focusMs)}
                </div>
              ))}
              {continuity ? <p className="text-sm text-muted">{continuity}</p> : null}
              {focusGap ? <p className="text-sm text-muted">{focusGap}</p> : null}
            </Card>
          ) : null}
        </div>
      ) : null}

      {!loading && tab === "timetable" ? (
        <div className="space-y-4 timetable-page">
          <section className="panel schedule">
            <div className="panel-heading">
              <h2><CalendarDays size={20} />Weekly schedule</h2>
              <span className="text-sm text-muted">{subjectGroups.length} subjects</span>
            </div>
            <div className="weekdays" role="group" aria-label="Filter by weekday">
              {["All", ...DAYS].map((day) => (
                <button type="button" key={day} aria-pressed={weekday === day} onClick={() => setWeekday(day)}>
                  <span>{day}</span>
                  <strong>{day === "All" ? subjectGroups.length : subjectsOn(classes, day).length}</strong>
                </button>
              ))}
            </div>
          </section>
          <details className="panel disclosure">
            <summary><FileUp size={19} />Import timetable<ChevronDown size={18} /></summary>
            <div className="space-y-3 px-4 pb-5 sm:px-5">
              <textarea
                className={`${inputClass} min-h-24 py-2`}
                placeholder="Paste the timetable, or upload a PDF, Excel, Word file, or a photo."
                value={timetableText}
                onChange={(event) => setTimetableText(event.target.value)}
              />
              {timetableFiles.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {timetableFiles.map((file) => (
                    <button
                      key={file.id}
                      type="button"
                      className="inline-flex min-h-9 items-center gap-2 border border-border px-2 text-xs text-muted"
                      onClick={() => setTimetableFiles((rows) => rows.filter((item) => item.id !== file.id))}
                    >
                      {file.name}
                      <span aria-hidden="true">×</span>
                    </button>
                  ))}
                </div>
              ) : null}
              <input
                type="file"
                multiple
                accept={FILE_ACCEPT}
                className="block w-full text-sm text-muted"
                onChange={(event) => {
                  const list = Array.from(event.target.files ?? []);
                  event.target.value = "";
                  void run(() => addUploads(list, timetableFiles, setTimetableFiles));
                }}
              />
              <div className="flex flex-wrap gap-2">
                <PrimaryButton
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      const result = await importTimetable({
                        data: {
                          text: timetableText,
                          image: null,
                          files: timetableFiles.map(({ name, kind, text, mime, data }) => ({
                            name,
                            kind,
                            text,
                            mime,
                            data,
                          })),
                          mode: "replace",
                        },
                      });
                      if (!result.ok) {
                        setError(result.error);
                        return;
                      }
                      await refresh();
                      setTimetableText("");
                      setTimetableFiles([]);
                    })
                  }
                >
                  Extract and replace
                </PrimaryButton>
                <GhostButton
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      const result = await importTimetable({
                        data: {
                          text: timetableText,
                          image: null,
                          files: timetableFiles.map(({ name, kind, text, mime, data }) => ({
                            name,
                            kind,
                            text,
                            mime,
                            data,
                          })),
                          mode: "append",
                        },
                      });
                      if (!result.ok) {
                        setError(result.error);
                        return;
                      }
                      await refresh();
                      setTimetableFiles([]);
                    })
                  }
                >
                  Extract and add
                </GhostButton>
                {timetableFiles.length > 0 ? (
                  <GhostButton onClick={() => setTimetableFiles([])}>Clear files</GhostButton>
                ) : null}
              </div>
            </div>
          </details>
          <details className="panel disclosure" open={subjectGroups.length === 0}>
            <summary><Plus size={19} />Add a subject<ChevronDown size={18} /></summary>
            <div className="space-y-3 px-4 pb-5 sm:px-5">
              <input
                className={inputClass}
                placeholder="Subject"
                value={draftSubject}
                onChange={(event) => setDraftSubject(event.target.value)}
              />
              <DayPicks
                days={draftDays}
                onToggle={(day) =>
                  setDraftDays((days) => (days.includes(day) ? days.filter((item) => item !== day) : [...days, day]))
                }
              />
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-sm font-medium text-muted">Attended</span>
                  <input
                    className={inputClass}
                    type="number"
                    min={0}
                    placeholder="0"
                    value={draftAttended}
                    onChange={(event) => setDraftAttended(event.target.value)}
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-sm font-medium text-muted">Taken</span>
                  <input
                    className={inputClass}
                    type="number"
                    min={0}
                    placeholder="0"
                    value={draftHeld}
                    onChange={(event) => setDraftHeld(event.target.value)}
                  />
                </label>
              </div>
              <p className="text-sm text-muted">
                Attended and taken are optional. Leave them empty if this subject has not been held yet.
              </p>
              <PrimaryButton
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    await commitSubject("", draftSubject, draftDays, draftAttended, draftHeld);
                  setWeekday("All");
                    setDraftSubject("");
                    setDraftDays([]);
                    setDraftAttended("");
                    setDraftHeld("");
                  })
                }
              >
                Add subject
              </PrimaryButton>
            </div>
          </details>
          <div className="grid gap-4 lg:grid-cols-2">
            {visibleGroups.length === 0 ? <p className="text-sm text-muted">{weekday === "All" ? "No subjects yet." : `No classes on ${weekday}.`}</p> : null}
            {visibleGroups.map((group) => (
              <SubjectCard
                key={group.key}
                group={group}
                onSave={(previous, subject, days, attended, held) =>
                  run(() => commitSubject(previous, subject, days, attended, held))
                }
                onDelete={(name) =>
                  run(async () => {
                    const result = await deleteSubject({ data: name });
                    if (!result.ok) throw new Error(result.error);
                    await refresh();
                  })
                }
              />
            ))}
          </div>
        </div>
      ) : null}

      {!loading && tab === "assignments" ? (
        <div className="space-y-4">
          <section className="panel mission-strip">
            <div className="eyebrow"><ListChecks size={17} />Assignment progress</div>
            <h2>{doneCount} of {assignments.length} completed</h2>
            <progress max={Math.max(1, assignments.length)} value={doneCount} aria-label="Completed assignments" />
          </section>
          <div className="task-tools">
            <div role="group" aria-label="Filter assignments">
              {(["All", "Open", "Completed"] as const).map((filter) => (
                <button key={filter} type="button" aria-pressed={filter === taskFilter}
                  onClick={() => { setTaskFilter(filter); setEditing(null); }}>
                  {filter}
                </button>
              ))}
            </div>
            <PrimaryButton
              ariaLabel="Add assignment"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  const created = await addAssignment();
                  setTaskFilter("All");
                  setEditing(created.id);
                  setAssignments((rows) => [
                    {
                      id: created.id,
                      title: "New assignment",
                      subject: "",
                      due: created.due,
                      done: false,
                    },
                    ...rows,
                  ]);
                })
              }
            >
              <Plus className="size-4" /> Add<span>assignment</span>
            </PrimaryButton>
          </div>
          {assignments.length === 0 ? <Card className="empty"><ListChecks /><p>No assignments yet. Add one to track its deadline.</p></Card> : null}
          {assignments.length > 0 && !filteredTasks.length && <Card className="empty"><ListChecks />No {taskFilter.toLowerCase()} assignments.</Card>}
          {filteredTasks.map((row) => (
            <Card key={row.id} className={`task-card ${row.done ? "completed" : ""}`}>
              <div className="task-head">
                <button
                  type="button"
                  aria-label={row.done ? "Mark open" : "Mark done"}
                  onClick={() => {
                    const done = !row.done;
                    const next = { ...row, done };
                    if (editing === row.id && taskFilter !== "All") setEditing(null);
                    setAssignments((rows) => rows.map((item) => (item.id === row.id ? next : item)));
                    if (done) keepMark("assignment_done", next.id, next.title);
                    else setMarks((rows) => rows.filter((item) => !(item.kind === "assignment_done" && item.refId === next.id)));
                    void updateAssignment({ data: next });
                  }}
                  className="icon-button hover:text-mint"
                >
                  {row.done ? <CircleCheck size={24} className="text-mint" /> : <Circle size={24} />}
                </button>
                <button type="button" className="task-details" aria-expanded={editing === row.id}
                  onClick={() => setEditing(editing === row.id ? null : row.id)}>
                  <span>
                    <strong>{row.title || "Untitled assignment"}</strong>
                    <small>{row.subject || "No subject"}</small>
                  </span>
                  <Deadline row={row} />
                  {editing === row.id ? <ChevronDown size={17} /> : <Pencil size={15} />}
                </button>
              </div>
              {editing === row.id && (
                <div className="task-editor">
                  <Field label="Assignment">
                    <input
                      className={inputClass}
                      value={row.title}
                      onChange={(event) => {
                        const title = event.target.value;
                        setAssignments((rows) => rows.map((item) => (item.id === row.id ? { ...item, title } : item)));
                      }}
                      onBlur={(event) => void updateAssignment({ data: { ...row, title: event.target.value } })}
                    />
                  </Field>
                  <Field label="Subject">
                    <input
                      className={inputClass}
                      placeholder="Subject"
                      value={row.subject}
                      onChange={(event) => {
                        const subject = event.target.value;
                        setAssignments((rows) => rows.map((item) => (item.id === row.id ? { ...item, subject } : item)));
                      }}
                      onBlur={(event) => void updateAssignment({ data: { ...row, subject: event.target.value } })}
                    />
                  </Field>
                  <Field label="Due date">
                    <input
                      className={inputClass}
                      type="date"
                      value={row.due}
                      onChange={(event) => {
                        const due = event.target.value;
                        const next = { ...row, due };
                        setAssignments((rows) => rows.map((item) => (item.id === row.id ? next : item)));
                        void updateAssignment({ data: next });
                      }}
                    />
                  </Field>
                  <button
                    type="button"
                    aria-label="Delete assignment"
                    className="inline-flex min-h-11 min-w-11 items-center justify-center text-muted hover:text-fg"
                    onClick={() =>
                      run(async () => {
                        await deleteAssignment({ data: row.id });
                        setAssignments((rows) => rows.filter((item) => item.id !== row.id));
                      })
                    }
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              )}
            </Card>
          ))}
        </div>
      ) : null}

      {!loading && tab === "academics" ? (
        <div className="space-y-4">
          <section className="panel mission-strip grades">
            <div className="eyebrow"><GraduationCap size={18} />Semester grades</div>
            <h2>{score} <small>CGPA</small></h2>
            <p>{courseCount} courses · {courses.reduce((total, row) => total + (row.name.trim() ? row.credits : 0), 0)} credits</p>
          </section>
          <details className="panel disclosure">
            <summary><FileUp size={19} />Import course grades<ChevronDown size={18} /></summary>
            <div className="space-y-3 px-4 pb-5 sm:px-5">
              <textarea
                className={`${inputClass} min-h-24 py-2`}
                placeholder="Paste a mark sheet or subject list, or upload a photo."
                value={academicsText}
                onChange={(event) => setAcademicsText(event.target.value)}
              />
              <Field label="Mark sheet photo">
                <input
                  type="file"
                  accept="image/*"
                  className="block w-full text-sm text-muted"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (!file) return;
                    resizeImage(file)
                      .then(setAcademicsImage)
                      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Photo failed"));
                  }}
                />
              </Field>
              {academicsImage ? <p className="text-sm text-muted">Photo ready.</p> : null}
              <div className="flex flex-wrap gap-2">
                <PrimaryButton
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      const result = await importAcademics({
                        data: { text: academicsText, image: academicsImage, mode: "replace" },
                      });
                      if (!result.ok) {
                        setError(result.error);
                        return;
                      }
                      await refresh();
                      setAcademicsText("");
                      setAcademicsImage(null);
                    })
                  }
                >
                  Extract and replace
                </PrimaryButton>
                <GhostButton
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      const result = await importAcademics({
                        data: { text: academicsText, image: academicsImage, mode: "append" },
                      });
                      if (!result.ok) {
                        setError(result.error);
                        return;
                      }
                      await refresh();
                    })
                  }
                >
                  Extract and add
                </GhostButton>
                {academicsImage ? <GhostButton onClick={() => setAcademicsImage(null)}>Clear photo</GhostButton> : null}
              </div>
            </div>
          </details>
          <PrimaryButton
            disabled={busy}
            onClick={() =>
              run(async () => {
                const created = await addCourse();
                setCourses((rows) => [...rows, { id: created.id, name: "", credits: 4, grade: "A" }]);
              })
            }
          >
            <Plus className="mr-1 size-4" /> Add course
          </PrimaryButton>
          {courses.map((row) => (
            <Card key={row.id} className="course-row">
              <div className="grade-bar">
                <span>{row.grade ? `${POINTS[row.grade]} / 10 points` : "Ungraded"}</span>
                <div>{Array.from({ length: 10 }, (_, i) => <i key={i} className={i < POINTS[row.grade] ? "filled" : ""} />)}</div>
              </div>
              <Field label="Course">
                <input
                  className={inputClass}
                  placeholder="Course"
                  value={row.name}
                  onChange={(event) => {
                    const name = event.target.value;
                    setCourses((rows) => rows.map((item) => (item.id === row.id ? { ...item, name } : item)));
                  }}
                  onBlur={(event) => {
                    const name = event.target.value;
                    if (name.trim()) keepMark("grade_set", row.id, name);
                    void updateCourse({ data: { ...row, name } });
                  }}
                />
              </Field>
              <Field label="Credits">
                <input
                  className={inputClass}
                  type="number"
                  min={1}
                  max={8}
                  value={row.credits}
                  onChange={(event) => {
                    const credits = Number(event.target.value);
                    setCourses((rows) => rows.map((item) => (item.id === row.id ? { ...item, credits } : item)));
                  }}
                  onBlur={(event) =>
                    void updateCourse({ data: { ...row, credits: Number(event.target.value) } })
                  }
                />
              </Field>
              <Field label="Grade">
                <select
                  className={inputClass}
                  value={row.grade}
                  onChange={(event) => {
                    const grade = event.target.value;
                    const next = { ...row, grade };
                    setCourses((rows) => rows.map((item) => (item.id === row.id ? next : item)));
                    if (next.name.trim()) keepMark("grade_set", next.id, next.name);
                    void updateCourse({ data: next });
                  }}
                >
                  <option value="">—</option>
                  {GRADES.map((grade) => (
                    <option key={grade}>{grade}</option>
                  ))}
                </select>
              </Field>
              <button
                type="button"
                aria-label="Delete course"
                className="inline-flex min-h-11 min-w-11 items-center justify-center text-muted hover:text-fg"
                onClick={() =>
                  run(async () => {
                    await deleteCourse({ data: row.id });
                    setCourses((rows) => rows.filter((item) => item.id !== row.id));
                  })
                }
              >
                <Trash2 className="size-4" />
              </button>
            </Card>
          ))}
        </div>
      ) : null}

      {!loading && tab === "ai" ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="space-y-3 lg:col-span-2">
            <h2 className="tool-title"><Sparkles size={20} />Ask anything</h2>
            <p className="text-sm text-muted">Attach a PDF, PowerPoint, Word file, text, or a photo.</p>
            <div className="chat-log space-y-3">
              {chat.length === 0 ? (
                <div className="ai-welcome">
                  <Orbit size={42} strokeWidth={1.3} />
                  <h3>What are you studying?</h3>
                  <div>
                    {["Quiz me on", "Explain", "Give me an example of"].map((prompt) => (
                      <button type="button" key={prompt} onClick={() => {
                        setQuestion(`${prompt} ${brief.tab === "assignments" ? brief.line : ""}`);
                        questionInput.current?.focus();
                      }}>{prompt}…</button>
                    ))}
                  </div>
                </div>
              ) : (
                chat.map((message) => (
                  <p
                    key={message.id}
                    className={`whitespace-pre-wrap ${message.role === "user" ? "ml-auto bg-primary/10" : "bg-surface-2"}`}
                  >
                    <strong className="mb-1 block text-xs text-primary">{message.role === "user" ? "You" : "ATLAS"}</strong>
                    {visibleChat(message.content)}
                  </p>
                ))
              )}
            </div>
            {chatFiles.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {chatFiles.map((file) => (
                  <button
                    key={file.id}
                    type="button"
                    className="inline-flex min-h-9 items-center gap-2 border border-border px-2 text-xs text-muted"
                    onClick={() => setChatFiles((rows) => rows.filter((item) => item.id !== file.id))}
                  >
                    {file.name}
                    <span aria-hidden="true">×</span>
                  </button>
                ))}
              </div>
            ) : null}
            <input
              type="file"
              multiple
              accept={FILE_ACCEPT}
              className="block w-full text-sm text-muted"
              onChange={(event) => {
                const list = Array.from(event.target.files ?? []);
                event.target.value = "";
                void run(() => addUploads(list, chatFiles, setChatFiles));
              }}
            />
            <div className="chat-compose">
              <input
                className={inputClass}
                ref={questionInput}
                placeholder="Ask ATLAS"
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== "Enter") return;
                  event.preventDefault();
                  void run(sendChat);
                }}
              />
              <PrimaryButton disabled={busy} onClick={() => void run(sendChat)}>
                <Send size={16} /> Send
              </PrimaryButton>
              <GhostButton
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await clearChat();
                    setChat([]);
                  })
                }
              >
                Clear
              </GhostButton>
            </div>
          </Card>
          <Card className="space-y-3">
            <h2 className="tool-title"><NotebookPen size={20} />Notes</h2>
            <textarea
              className={`${inputClass} min-h-32 py-2`}
              placeholder="Paste lecture notes, or attach the file"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
            />
            {noteFiles.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {noteFiles.map((file) => (
                  <button
                    key={file.id}
                    type="button"
                    className="inline-flex min-h-9 items-center gap-2 border border-border px-2 text-xs text-muted"
                    onClick={() => setNoteFiles((rows) => rows.filter((item) => item.id !== file.id))}
                  >
                    {file.name}
                    <span aria-hidden="true">×</span>
                  </button>
                ))}
              </div>
            ) : null}
            <input
              type="file"
              multiple
              accept={FILE_ACCEPT}
              className="block w-full text-sm text-muted"
              onChange={(event) => {
                const list = Array.from(event.target.files ?? []);
                event.target.value = "";
                void run(() => addUploads(list, noteFiles, setNoteFiles));
              }}
            />
            <PrimaryButton
              disabled={busy}
              onClick={() =>
                run(async () => {
                  const files = noteFiles.map(({ name, kind, text, mime, data }) => ({
                    name,
                    kind,
                    text,
                    mime,
                    data,
                  }));
                  const result = await summarizeNotes({ data: { notes, files } });
                  if (!result.ok) setError(result.error);
                  else setSummary(result.text);
                })
              }
            >
              Summarize
            </PrimaryButton>
            {summary ? <p className="whitespace-pre-wrap text-sm text-fg">{summary}</p> : null}
          </Card>
          <Card className="space-y-3">
            <h2 className="tool-title"><CalendarDays size={20} />Study plan</h2>
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-sm font-medium text-muted">Days</span>
                <input
                  className={inputClass}
                  type="number"
                  min={1}
                  max={90}
                  value={planDays}
                  onChange={(event) => {
                    setPlanUntil("");
                    setPlanDays(Number(event.target.value));
                  }}
                />
              </label>
              <label className="block space-y-1">
                <span className="text-sm font-medium text-muted">Or finish by</span>
                <input
                  className={inputClass}
                  type="date"
                  value={planUntil}
                  onChange={(event) => {
                    const value = event.target.value;
                    setPlanUntil(value);
                    if (!value) return;
                    const left = daysUntil(value);
                    if (left < 1) {
                      setError("That date has already passed.");
                      return;
                    }
                    if (left > 90) {
                      setError("Keep the plan inside 90 days.");
                      return;
                    }
                    setError("");
                    setPlanDays(Math.min(90, left));
                  }}
                />
              </label>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                className={inputClass}
                placeholder="Add a topic"
                value={topicDraft}
                onChange={(event) => setTopicDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key !== "Enter") return;
                  event.preventDefault();
                  addTopic();
                }}
              />
              <GhostButton onClick={addTopic}>Add</GhostButton>
            </div>
            {topics.length > 0 ? (
              <div className="space-y-1">
                {topics.map((topic, index) => (
                  <div key={`${topic}-${index}`} className="flex items-center justify-between gap-3 text-sm">
                    <span>
                      {index + 1}. {topic}
                    </span>
                    <button
                      type="button"
                      className="inline-flex min-h-9 items-center text-xs tracking-[0.12em] text-muted uppercase"
                      onClick={() => setTopics((rows) => rows.filter((_, item) => item !== index))}
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted">Add the topics this plan has to cover.</p>
            )}
            <PrimaryButton
              disabled={busy}
              onClick={() =>
                run(async () => {
                  const result = await makeStudyPlan({ data: { days: planDays, until: planUntil, topics } });
                  if (!result.ok) setError(result.error);
                  else setPlan(result.text);
                })
              }
            >
              Plan
            </PrimaryButton>
            {plan ? <p className="whitespace-pre-wrap text-sm text-fg">{plan}</p> : null}
          </Card>
        </div>
      ) : null}

      {!loading && tab === "settings" ? (
        <div className="grid items-start gap-4 lg:grid-cols-[1.2fr_1fr]">
          <Card className="space-y-3">
            <h2 className="tool-title"><KeyRound size={20} />Your AI key</h2>
            <p className="text-sm text-muted">
              If you save a key, your chats bill that key. Clear it and ATLAS uses the shared key
              {sharedAvailable ? ", which is set." : ", which is not set yet."}
              {hasPersonal && personalHint ? ` Your key ends in ${personalHint}.` : ""}
            </p>
            <Field label="API endpoint">
              <input
                className={inputClass}
                value={endpoint}
                onChange={(event) => setEndpoint(event.target.value)}
                placeholder="https://openrouter.ai/api/v1"
              />
            </Field>
            <Field label="Model">
              <input
                className={inputClass}
                value={model}
                onChange={(event) => setModel(event.target.value)}
                placeholder="openai/gpt-4o-mini"
              />
            </Field>
            <Field label="API key">
              <input
                className={inputClass}
                type="password"
                value={apiKey}
                onChange={(event) => setApiKey(event.target.value)}
                placeholder={hasPersonal ? "Paste a new key to replace it" : "Paste your key"}
                autoComplete="off"
              />
            </Field>
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={clearKey}
                onChange={(event) => setClearKey(event.target.checked)}
              />
              Clear my key and use the shared one
            </label>
            <PrimaryButton
              disabled={busy}
              onClick={() =>
                run(async () => {
                  const result = await saveAiPrefs({
                    data: { endpoint, model, apiKey, clearKey },
                  });
                  if (!result.ok) return;
                  setHasPersonal(result.hasPersonal);
                  setPersonalHint(result.personalHint);
                  setApiKey("");
                  setClearKey(false);
                })
              }
            >
              Save
            </PrimaryButton>
          </Card>
          <Card className="space-y-3">
            <div className="pulse-art"><Activity size={30} /></div>
            <h2 className="tool-title">Semester pulse</h2>
            <p className="text-sm text-muted">
              Show your focus streak, weekly activity and recent milestones on the overview. Hiding them keeps your history intact.
            </p>
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={pulseOn}
                onChange={(event) => {
                  const enabled = event.target.checked;
                  setPulseOn(enabled);
                  void setPulseEnabled({ data: enabled });
                }}
              />
              Show semester pulse
            </label>
          </Card>
        </div>
      ) : null}
    </BoardShell>
  );
}
