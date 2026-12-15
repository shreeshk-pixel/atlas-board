export type FocusDay = { day: string; ms: number };

export function focusActivity(today: string, totals: FocusDay[]) {
  const days = new Map(totals.map(({ day, ms }) => [day, ms]));
  const anchor = Date.parse(today);
  const before = (offset: number) => new Date(anchor - offset * 86400000).toISOString().slice(0, 10);
  const week = Array.from({ length: 7 }, (_, i) => {
    const day = before(6 - i);
    return { day, ms: days.get(day) ?? 0 };
  });

  // Allow the current day to finish before breaking yesterday's streak.
  const counts = (offset: number) => (days.get(before(offset)) ?? 0) >= 60000;
  const start = counts(0) ? 0 : 1;
  let streak = 0;
  while (counts(streak + start)) streak++;
  return { week, streak };
}

export type Activity = ReturnType<typeof focusActivity>;

export function formatFocus(ms: number) {
  if (ms < 1000) return "0s";
  const minutes = Math.round(ms / 60000);
  if (minutes < 1) return `${Math.round(ms / 1000)}s`;
  return `${minutes} min`;
}
