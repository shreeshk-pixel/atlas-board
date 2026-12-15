import { useState } from "react";
import { ChartNoAxesColumn, ChevronRight, Flame, Orbit } from "lucide-react";
import { formatFocus, type Activity } from "@/lib/atlas/activity";
import type { Tab } from "./board-shell";

type Metric = {
  label: string;
  value: string;
  detail: string;
  fraction: number;
  tab: Tab;
};

const colors = ["#baabff", "#71e4c5", "#ffac75"];

// Draw all circles in the same orbital plane. Each planet stops at its
// fraction of a revolution, with the top of the orbit as the origin.
export function AcademicOrbit({ metrics, navigate }: {
  metrics: Metric[];
  navigate: (tab: Tab) => void;
}) {
  const [selected, select] = useState<number | null>(null);
  const current = selected === null ? null : metrics[selected];
  return (
    <section className="panel instrument orbit-panel">
      <h2 className="tool-title"><Orbit size={20} />Academic orbit</h2>
      <div className="orbit-content">
        <div className="orrery">
          <svg viewBox="-126 -88 252 176" aria-hidden="true">
            <defs>
              <radialGradient id="solar-disc" cx="30%" cy="26%" r="72%">
                <stop stopColor="#fffad1" /><stop offset=".55" stopColor="#ffc077" /><stop offset="1" stopColor="#ec6239" />
              </radialGradient>
              <radialGradient id="corona">
                <stop stopColor="#ff974c" stopOpacity=".8" /><stop offset="1" stopColor="#ff7849" stopOpacity="0" />
              </radialGradient>
            </defs>
            <circle r="49" fill="url(#corona)" className="corona" />
            <g transform="rotate(-22)">
              {metrics.map(({ label, fraction }, index) => {
                const radius = 53 + index * 31;
                const progress = Math.max(0, Math.min(fraction, 1));
                const angle = 2 * Math.PI * progress;
                const x = Math.sin(angle) * radius;
                const y = -Math.cos(angle) * radius * .61;
                return (
                  <g key={label} className="trajectory" style={{ color: colors[index] }}
                    opacity={current && selected !== index ? .4 : 1}>
                    <defs>
                      <radialGradient id={`world-${index}`} cx="30%" cy="26%" r="78%">
                        <stop stopColor="#fff" /><stop offset=".46" stopColor="currentColor" />
                        <stop offset="1" stopColor="#272341" />
                      </radialGradient>
                    </defs>
                    <g transform="scale(1 .61)">
                      <circle r={radius} fill="none" stroke="currentColor" strokeOpacity=".33" strokeDasharray="3 4" />
                      <circle r={radius} fill="none" pathLength="100" transform="rotate(-90)" className="orbit-arc"
                        stroke="currentColor" strokeWidth="1.6" strokeDasharray={`${progress * 100} 100`} />
                    </g>
                    <g transform={`translate(${x} ${y})`}>
                      <circle r="12" fill="currentColor" opacity=".18" />
                      <circle r="8" fill={`url(#world-${index})`} className="planet" />
                      <circle r="18" fill="transparent" className="cursor-pointer" onClick={() => select(index)} />
                    </g>
                  </g>
                );
              })}
            </g>
            <circle r="17" fill="url(#solar-disc)" />
            <circle r="22" fill="none" stroke="#ffbc78" strokeOpacity=".65" strokeDasharray="1 6" className="solar-dust" />
          </svg>
        </div>
        <div className="orbit-key">
          {metrics.map((metric, i) => (
            <button key={metric.label} type="button" aria-pressed={i === selected}
              onClick={() => select(i === selected ? null : i)}>
              <span style={{ background: colors[i], color: colors[i] }} />
              {metric.label}
              <strong>{metric.value}</strong>
            </button>
          ))}
        </div>
      </div>
      <div className="instrument-caption" aria-live="polite">
        {current ? (
          <button type="button" onClick={() => navigate(current.tab)}>
            {current.detail} <ChevronRight size={16} />
          </button>
        ) : "Select a planet or a metric for details."}
      </div>
    </section>
  );
}

function duration(ms: number) {
  const minutes = Math.round(ms / 60000);
  if (minutes < 60) return ms ? formatFocus(ms) : "0 min";
  const remainder = minutes % 60;
  return `${Math.floor(minutes / 60)}h${remainder ? ` ${remainder}m` : ""}`;
}

export function FocusWeek({ activity: { week, streak } }: { activity: Activity }) {
  const [picked, pick] = useState<string | null>(null);
  const max = Math.max(60000, ...week.map(({ ms }) => ms));
  const sum = week.reduce((total, day) => total + day.ms, 0);
  const selected = week.find(({ day }) => day === picked);
  const label = (day: string, short = false) => new Date(day).toLocaleDateString("en-IN", {
    timeZone: "UTC",
    ...(short ? { weekday: "short" } : { day: "numeric", month: "short" }),
  });
  return (
    <section className="panel instrument week-panel">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <h2 className="tool-title"><ChartNoAxesColumn size={20} />Focus time</h2>
        <span className="streak"><Flame size={15} />{streak ? `${streak}-day streak` : "No streak yet"}</span>
      </div>
      <div className="week-total" aria-live="polite">
        <strong>{duration(selected ? selected.ms : sum)}</strong>
        {selected ? label(selected.day) : "Last 7 days"}
      </div>
      <div className="week-chart">
        {week.map(({ day, ms }) => (
          <button key={day} type="button" aria-pressed={day === picked}
            title={`${label(day)} · ${duration(ms)}`}
            aria-label={`${label(day)}, ${duration(ms)}`}
            onClick={() => pick(picked === day ? null : day)}>
            <span><i style={{ height: ms ? `${Math.max(5, 100 * ms / max)}%` : "2px" }} /></span>
            {label(day, true)}
          </button>
        ))}
      </div>
      <div className="instrument-caption">
        {selected ? <button type="button" onClick={() => pick(null)}>Show week <ChevronRight size={16} /></button>
          : !streak ? "Record one focus minute to start a streak."
          : week[6].ms < 60000 ? "Reach one minute today to continue your streak."
          : "One focus minute a day keeps your streak going."}
      </div>
    </section>
  );
}
