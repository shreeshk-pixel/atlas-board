import { strict as assert } from "node:assert";
import { test } from "node:test";
import { focusActivity } from "./activity.ts";

test("a new account has a full empty week and no streak", () => {
  const result = focusActivity("2026-01-03", []);
  assert.equal(result.streak, 0);
  assert.equal(result.week[0].day, "2025-12-28");
  assert.equal(result.week[6].day, "2026-01-03");
  assert.ok(result.week.every(({ ms }) => ms === 0));
});

test("a streak can outlast the visible week and the recent session list", () => {
  const totals = Array.from({ length: 15 }, (_, i) => ({
    day: `2026-01-${i + 10}`, ms: 60000,
  }));
  const activity = focusActivity("2026-01-24", totals);
  assert.equal(activity.streak, 15);
  assert.equal(activity.week.length, 7);
  assert.equal(focusActivity("2026-01-25", totals).streak, 15);
  assert.equal(focusActivity("2026-01-26", totals).streak, 0);
});

test("short days still contribute minutes but break a streak", () => {
  const result = focusActivity("2024-03-01", [
    { day: "2024-02-28", ms: 90000 },
    { day: "2024-02-29", ms: 59999 },
    { day: "2024-03-01", ms: 60000 },
  ]);
  assert.equal(result.week[5].ms, 59999);
  assert.equal(result.streak, 1);
});
