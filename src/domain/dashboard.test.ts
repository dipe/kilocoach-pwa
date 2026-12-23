// Portiert aus OpenDaysNoticeTest, WeightReminderTest, DashboardUiStateTest und BalanceToneTest; dazu die Ringanteile.
import { describe, expect, it } from "vitest";
import type { DayStatus, DaySummary } from "./balance";
import { balanceSweeps, balanceTone, dashboardState, daySweeps, openPastDays } from "./dashboard";
import { formatKcal } from "./format";
import { type LogicalDate, minusDays, parseDate as d, plusDays } from "./time";
import { weightReminderDueDays } from "./weight";

const today = d("2026-06-10"); // Mittwoch
const day = (date: LogicalDate, status: DayStatus = "OPEN", extra: Partial<DaySummary> = {}): DaySummary => {
  const s = { date, trendKg: 80, bmr: 1730, baseFactor: 1.2, targetDeficit: 300, activityKcal: 252.29, tdee: 2328, intakeKcal: 1900, minIntake: 1530, status, ...extra };
  return { balance: s.intakeKcal - s.tdee, ...s };
};

describe("offene Vortage", () => {
  const range = (from: string, open: string[]) => {
    const days: DaySummary[] = [];
    for (let date = d(from); date <= today; date = plusDays(date, 1)) days.push(day(date, open.includes(date) ? "OPEN" : "CLOSED"));
    return days;
  };
  it.each([
    ["aufsteigend", range("2026-06-03", ["2026-06-05", "2026-06-03"]).reverse(), "2026-06-01", ["2026-06-03", "2026-06-05"]],
    ["nie vor dem Starttag", range("2026-06-07", ["2026-06-07", "2026-06-08"]), "2026-06-08", ["2026-06-08"]],
    ["nicht außerhalb des Fensters", range("2026-06-02", ["2026-06-02"]), "2026-06-01", []],
    ["nie heute", range("2026-06-03", ["2026-06-10"]), "2026-06-01", []],
    ["heute minus 7 gehört dazu", range("2026-06-03", ["2026-06-03"]), "2026-06-01", ["2026-06-03"]],
  ])("%s", (_, days, start, expected) => expect(openPastDays(days, today, d(start))).toEqual(expected));
});

it("Gewichtshinweis ab 2 Tagen, ohne Messung zählt der Profiltag", () => {
  const now = d("2026-12-03");
  const created = d("2026-11-30");
  expect(weightReminderDueDays(d("2026-12-01"), now, created)).toBe(2);
  expect(weightReminderDueDays(d("2026-12-02"), now, created)).toBeNull();
  expect(weightReminderDueDays(now, now, created)).toBeNull();
  expect(weightReminderDueDays(null, now, created)).toBe(3);
  expect(weightReminderDueDays(null, created, created)).toBeNull();
});

describe("Startseite", () => {
  const start = d("2026-06-01");
  it("Zufuhr 1900 ergibt Bilanz −428 und gerundete Aktivität", () => {
    expect(dashboardState([day(today)], today, start)).toMatchObject({ activityKcal: 252, nothingLogged: false, today: { balance: -428 } });
  });
  it("„Noch nichts erfasst“ nur ohne Zufuhr und ohne Aktivität", () => {
    expect(dashboardState([day(today, "OPEN", { tdee: 2076, intakeKcal: 0, activityKcal: 0 })], today, start)).toMatchObject({ nothingLogged: true, today: { balance: -2076 } });
    expect(dashboardState([day(today, "OPEN", { intakeKcal: 0, activityKcal: 100 })], today, start)?.nothingLogged).toBe(false);
  });
  it("offene Vortage aufsteigend", () => {
    const days = [day(minusDays(today, 5)), day(minusDays(today, 7)), day(minusDays(today, 3), "CLOSED"), day(today)];
    expect(dashboardState(days, today, start)?.openDays).toEqual([minusDays(today, 7), minusDays(today, 5)]);
  });
  it("ohne Tageswerte für heute null", () => {
    expect(dashboardState([], today, start)).toBeNull();
    expect(dashboardState([day(minusDays(today, 1))], today, start)).toBeNull();
  });
  it("laufende Woche: 2 von 3 Tagen sind zu wenig Daten", () => {
    const days = [day(minusDays(today, 2), "CLOSED"), day(minusDays(today, 1), "CLOSED"), day(today)];
    expect(dashboardState(days, today, start)?.week).toMatchObject({ closedDays: 2, daysInWeek: 3, enoughData: false, avgBalance: null });
  });
});

it("Farbton der Bilanz", () => {
  expect([-501, -500, -1, 0, 1].map((b) => balanceTone(b, false))).toEqual(["muted", "deficit", "deficit", "neutral", "surplus"]);
  expect([-900, -300].map((b) => balanceTone(b, true))).toEqual(["muted", "muted"]);
});

it("Ringanteile", () => {
  expect(balanceSweeps(1000, 2000)).toEqual({ intake: 0.5, surplus: 0 });
  expect(balanceSweeps(2500, 2000)).toEqual({ intake: 1, surplus: 0.25 });
  expect(balanceSweeps(9000, 2000)).toEqual({ intake: 1, surplus: 1 });
  expect(balanceSweeps(1000, 0)).toEqual({ intake: 0, surplus: 0 });
  expect(daySweeps(1000, 2000, 500)).toEqual({ base: 0.75, activity: 0.25, intake: 0.5 });
  expect(daySweeps(4000, 2000, 500)).toEqual({ base: 0.375, activity: 0.125, intake: 1 });
  expect(daySweeps(0, 2000, 3000)).toEqual({ base: 0, activity: 1, intake: 0 });
  expect(daySweeps(0, 0, 0)).toEqual({ base: 0, activity: 0, intake: 0 });
});

it("kcal ohne Einheit", () => expect(formatKcal(-2076, true, false)).toBe("−2.076"));
