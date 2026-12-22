// Portierte Testfälle aus core-domain (LogicalDayTest, LogicalWeekTest, EnergyCalculatorTest, DeficitLimitsTest,
// WeightTrendTest, ForecastTest, WeekAggregator/CumulativeBalance) mit denselben Erwartungswerten.

import { describe, expect, it } from "vitest";
import { type DaySummary, computeDaySummaries, cumulativeBalance, dayStatus, settingsAt, summarizeWeek } from "./balance";
import * as E from "./energy";
import { actualForecast, planForecast } from "./forecast";
import { DEFAULT_SETTINGS, type SettingsPeriod, type WeightMeasurement } from "./model";
import * as T from "./time";
import { kgError, roundKg, trendAt, trendSeries, weeklyChangeKg, weightReminderDueDays } from "./weight";

const d = T.parseDate;
const B = "Europe/Berlin";
const local = (s: string) => T.zonedInstant(d(s.slice(0, 10)), +s.slice(11, 13), +s.slice(14, 16), B) + +s.slice(17, 19) * 1000;
const logical = (s: string) => T.logicalDayOf(local(s), B);
const utc = (s: string) => Date.parse(s);

describe("LogicalDay", () => {
  it("02:59:59 gehört zum Vortag, 03:00 beginnt den neuen Tag", () => {
    expect(logical("2026-06-10T02:59:59")).toBe("2026-06-09");
    expect(logical("2026-06-10T03:00:00")).toBe("2026-06-10");
    expect(logical("2026-06-10T00:00:00")).toBe("2026-06-09");
    expect(logical("2026-01-01T01:00:00")).toBe("2025-12-31");
  });
  it("Sommerzeit", () => {
    expect(T.logicalDayOf(utc("2026-03-29T00:59:59Z"), B)).toBe("2026-03-28");
    expect(T.logicalDayOf(utc("2026-03-29T01:00:00Z"), B)).toBe("2026-03-29");
  });
  it("Winterzeit: doppelte Stunde gehört komplett zum Vortag", () => {
    for (const s of ["2026-10-25T00:00:00Z", "2026-10-25T00:30:00Z", "2026-10-25T01:00:00Z", "2026-10-25T01:59:59Z"]) {
      expect(T.logicalDayOf(utc(s), B), s).toBe("2026-10-24");
    }
    expect(T.logicalDayOf(utc("2026-10-25T02:00:00Z"), B)).toBe("2026-10-25");
  });
  it("nextBoundary", () => {
    expect(T.nextBoundary(utc("2026-03-28T12:00:00Z"), B)).toBe(utc("2026-03-29T01:00:00Z"));
    expect(T.nextBoundary(utc("2026-10-24T12:00:00Z"), B)).toBe(utc("2026-10-25T02:00:00Z"));
    const boundary = local("2026-06-10T03:00:00");
    expect(T.nextBoundary(boundary, B)).toBe(local("2026-06-11T03:00:00"));
    expect(T.nextBoundary(boundary - 1, B)).toBe(boundary);
    expect(T.nextBoundary(local("2026-06-10T00:30:00"), B)).toBe(local("2026-06-10T03:00:00"));
  });
  it("Tag der Zeitumstellung dauert 23 bzw. 25 Stunden", () => {
    const hours = (s: string) => (T.startOfLogicalDay(T.plusDays(d(s), 1), B) - T.startOfLogicalDay(d(s), B)) / 3_600_000;
    expect(hours("2026-03-28")).toBe(23);
    expect(hours("2026-10-24")).toBe(25);
    expect(hours("2026-06-10")).toBe(24);
  });
  it("Datumsarithmetik", () => {
    expect(T.plusDays(d("2026-12-31"), 1)).toBe("2027-01-01");
    expect(T.minusDays(d("2026-12-31"), 1)).toBe("2026-12-30");
    expect(() => d("2026-02-30")).toThrow();
  });
});

describe("LogicalWeek", () => {
  it("Wochenwechsel Montag 03:00", () => {
    expect(T.weekOf(logical("2026-06-01T02:59:00"))).toEqual({ year: 2026, week: 22 });
    expect(T.weekOf(logical("2026-06-01T03:00:00"))).toEqual({ year: 2026, week: 23 });
  });
  it("ISO-Jahresgrenzen", () => {
    expect(T.weekOf(d("2026-12-31"))).toEqual({ year: 2026, week: 53 });
    expect(T.weekOf(d("2027-01-03"))).toEqual({ year: 2026, week: 53 });
    expect(T.weekOf(d("2027-01-04"))).toEqual({ year: 2027, week: 1 });
    expect(T.weekOf(d("2026-01-01"))).toEqual({ year: 2026, week: 1 });
    expect(T.weekOf(d("2021-01-01"))).toEqual({ year: 2020, week: 53 });
  });
  it("Montag einer Woche", () => {
    expect(T.mondayOf({ year: 2026, week: 23 })).toBe("2026-06-01");
    expect(T.mondayOf({ year: 2026, week: 53 })).toBe("2026-12-28");
    expect(T.mondayOf({ year: 2025, week: 1 })).toBe("2024-12-30");
  });
  it("Teilwochen", () => {
    expect(T.daysInWeek({ year: 2026, week: 23 }, d("2026-06-03"))).toHaveLength(5);
    expect(T.daysInWeek({ year: 2026, week: 23 }, d("2026-06-07"))).toEqual(["2026-06-07"]);
    expect(T.daysInWeek({ year: 2026, week: 22 }, d("2026-06-03"))).toEqual([]);
    expect(T.weekNumberSinceStart(d("2026-06-03"), d("2026-06-07"))).toBe(1);
    expect(T.weekNumberSinceStart(d("2026-06-03"), d("2026-06-08"))).toBe(2);
  });
});

describe("Energie", () => {
  it("BMR", () => {
    expect(E.bmr("MALE", 80, 180, 40)).toBeCloseTo(1730, 9);
    expect(E.bmr("FEMALE", 65, 165, 30)).toBeCloseTo(1370.25, 9);
    expect(() => E.bmr("MALE", 0, 180, 40)).toThrow();
    expect(E.age(1986, d("2026-12-31"))).toBe(40);
    expect(E.age(1986, logical("2027-01-01T02:00:00"))).toBe(40);
    expect(E.age(1986, logical("2027-01-01T03:00:00"))).toBe(41);
  });
  it("TDEE und Mindestzufuhr runden wie Kotlin", () => {
    expect(E.tdee(1730, 1.2, 0)).toBe(2076);
    expect(E.tdee(1730, 1.2, 280)).toBe(2356);
    expect(E.tdee(1370.25, 1.3, 0)).toBe(1781);
    expect(E.tdee(1730, 1.05, 0)).toBe(1817);
    expect(E.tdee(1000, 1, 0.5)).toBe(1001);
    expect(E.minIntake(1370.25)).toBe(1170);
    expect(E.minIntake(970.5)).toBe(771);
  });
  it("6-Monats-Schätzung und Zielgewicht", () => {
    expect(E.sixMonthLossKg(300)).toBeCloseTo(54600 / 7700, 9);
    expect(E.targetWeightRange(180)).toEqual({ min: 60, max: 80.6 });
    expect(E.targetWeightRange(165)).toEqual({ min: 50.4, max: 67.7 });
  });
  it("Basisfaktor-Raster", () => {
    expect(E.BaseFactor.snap(1.362)).toBe(1.35);
    expect(E.BaseFactor.snap(0.715)).toBe(1.0);
    expect(E.BaseFactor.snap(1.847)).toBe(1.6);
    expect(E.BaseFactor.values()).toHaveLength(13);
    expect(E.BaseFactor.isValid(1.25)).toBe(true);
    expect(E.BaseFactor.isValid(1.23)).toBe(false);
    expect(E.BaseFactor.isValid(1.65)).toBe(false);
  });
  it("Defizitgrenzen", () => {
    expect(E.maxDeficit(2076, 1730, 1.2)).toEqual({ valueKcal: 500, locked: false });
    expect(E.maxDeficit(1644, 1370.25, 1.2)).toEqual({ valueKcal: 450, locked: false });
    expect(E.maxDeficit(1630, 1730, 1.2)).toEqual({ valueKcal: 100, locked: false });
    expect(E.maxDeficit(1629, 1730, 1.2)).toEqual({ valueKcal: 75, locked: true });
    expect(E.maxDeficit(1400, 1730, 1.2)).toEqual({ valueKcal: 0, locked: true });
    expect(E.deficitSteps(450)).toHaveLength(15);
    expect(E.deficitSteps(75)).toEqual([]);
  });
  it("Aktivität netto", () => {
    expect(E.activityNetKcal(1, 1730, 60)).toBe(0);
    expect(E.activityNetKcal(8, 1680, 60)).toBeCloseTo(490, 9);
  });
});

describe("Gewichtstrend", () => {
  const day = (n: number) => T.plusDays(d("2026-01-01"), n);
  const m = (n: number, kg: number, minute = 0): WeightMeasurement => ({
    id: `${n}-${minute}`, updatedAt: "", logicalDate: day(n),
    timestamp: new Date(utc("2026-01-01T08:00:00Z") + (n * 1440 + minute) * 60_000).toISOString(), kg,
  });
  const at = (n: number, list: WeightMeasurement[]) => trendAt(day(n), trendSeries(list));

  it("Grundfälle", () => {
    expect(at(0, [])).toBeNull();
    expect(at(5, [m(0, 80)])).toBe(80);
    expect(at(2, [m(0, 80), m(2, 79)])).toBeCloseTo(79.81, 6);
    expect(at(3, [m(0, 80), m(2, 79), m(3, 79.5)])).toBeCloseTo(79.779, 6);
    expect(at(1, [m(0, 80), m(1, 90)])).toBeCloseTo(81, 6);
    expect(at(7, [m(0, 80), m(7, 78)])).toBeCloseTo(78.956594, 6);
    expect(at(2, [m(0, 80), m(2, 79, 0), m(2, 79.4, 10)])).toBeCloseTo(79.848, 6);
  });
  it("Wochenveränderung", () => {
    expect(weeklyChangeKg(day(14), [m(14, 79), m(0, 80)])).toBeCloseTo(-0.385616, 6);
    expect(weeklyChangeKg(day(10), [m(5, 80)])).toBeNull();
    expect(weeklyChangeKg(day(14), [])).toBeNull();
  });
  it("Eingabe und Erinnerung", () => {
    expect(roundKg(79.64)).toBe(79.6);
    expect(roundKg(79.65)).toBe(79.7);
    expect(kgError(29.9)).toBe("KG_OUT_OF_RANGE");
    expect(kgError(Number.NaN)).toBe("KG_INVALID");
    expect(weightReminderDueDays(d("2026-06-08"), d("2026-06-10"), d("2026-06-01"))).toBe(2);
    expect(weightReminderDueDays(d("2026-06-09"), d("2026-06-10"), d("2026-06-01"))).toBeNull();
  });
});

const today = d("2026-12-03");
const sum = (date: T.LogicalDate, balance: number, status: DaySummary["status"] = "CLOSED"): DaySummary => ({
  date, trendKg: 80, bmr: 1730, baseFactor: 1.2, targetDeficit: 500, activityKcal: 0,
  tdee: 2500, intakeKcal: 2500 + balance, minIntake: 1530, balance, status,
});
const days = (...b: number[]) => b.map((x, i) => sum(T.minusDays(today, i + 1), x));

describe("Prognose", () => {
  it("Plan", () => {
    expect(planForecast(80, 75, 500, today)).toEqual({ kind: "ON_DATE", date: "2027-02-18", days: 77 });
    expect(planForecast(80, 79, 300, today)).toEqual({ kind: "ON_DATE", date: T.plusDays(today, 26), days: 26 });
    expect(planForecast(80, 75, 0, today)).toBeNull();
    expect(planForecast(75, 75, 500, today)).toEqual({ kind: "REACHED" });
  });
  it("Ist", () => {
    const alt = days(...Array.from({ length: 8 }, (_, i) => (i % 2 === 0 ? -400 : -600)));
    expect(actualForecast(alt, 80, 78, today)).toEqual({ kind: "RANGE", mid: "2027-01-03", earliest: T.plusDays(today, 29), latest: T.plusDays(today, 34) });
    expect(actualForecast(days(...Array(6).fill(-500)), 80, 78, today)).toEqual({ kind: "TOO_LITTLE_DATA" });
    expect(actualForecast(days(...Array(8).fill(50)), 80, 78, today)).toEqual({ kind: "NOT_REACHABLE" });
    const r = actualForecast(days(-100, 60, -100, 60, -100, 60, -100, 60), 80, 78, today);
    expect(r.kind === "RANGE" && r.latest).toBeNull();
    expect(actualForecast([], 78, 78, today)).toEqual({ kind: "REACHED" });
  });
});

describe("Bilanz", () => {
  it("Tagesstatus", () => {
    expect(dayStatus(false, true, 2000, 1500)).toBe("OPEN");
    expect(dayStatus(true, false, 0, 1500)).toBe("OPEN");
    expect(dayStatus(true, true, 1499, 1500)).toBe("INVALID");
    expect(dayStatus(true, true, 1500, 1500)).toBe("CLOSED");
  });
  it("Kontrollbeispiel [T9]: Mo −150, Di −120, Mi +30", () => {
    const w = { year: 2026, week: 49 };
    const s = [sum(d("2026-11-30"), -150), sum(d("2026-12-01"), -120), sum(d("2026-12-02"), 30)];
    expect(summarizeWeek(w, s, d("2026-11-30"), today)).toEqual({ week: w, daysInWeek: 4, closedDays: 3, enoughData: true, avgBalance: -80, sumBalance: -240 });
    expect(summarizeWeek(w, s.slice(0, 2), d("2026-11-30"), today).avgBalance).toBeNull();
    expect(cumulativeBalance(s)).toEqual({ closedDays: 3, soll: -1500, ist: -240, differenz: 1260, avgBalance: -80 });
  });
  it("Einstellungshistorie", () => {
    const p = (validFrom: string, f: number): SettingsPeriod => ({ id: validFrom, updatedAt: "", validFrom: d(validFrom), baseFactor: f, targetDeficitKcal: 300 });
    const ps = [p("2026-06-10", 1.3), p("2026-06-01", 1.2)];
    expect(settingsAt(d("2026-06-05"), ps)?.baseFactor).toBe(1.2);
    expect(settingsAt(d("2026-06-10"), ps)?.baseFactor).toBe(1.3);
    expect(settingsAt(d("2026-05-01"), ps)?.baseFactor).toBe(1.2);
  });
  it("computeDaySummaries rechnet einen Tag vollständig", () => {
    const start = d("2026-06-01");
    const out = computeDaySummaries({
      profile: { id: "p", updatedAt: "", heightCm: 180, birthYear: 1986, sex: "MALE", createdDate: start },
      weights: [{ id: "w", updatedAt: "", logicalDate: start, timestamp: "2026-06-01T08:00:00Z", kg: 80 }],
      intake: [{ id: "i", updatedAt: "", logicalDate: start, timestamp: "", name: "Essen", kcal: 2000, source: "MANUAL" }],
      activities: [{ id: "a", updatedAt: "", logicalDate: start, typeId: "t", durationMin: 60, source: "MANUAL", excluded: false }],
      activityTypes: [{ id: "t", updatedAt: "", name: "Rad", met: 8 }],
      settings: { ...DEFAULT_SETTINGS, startDate: start },
      periods: [{ id: "s", updatedAt: "", validFrom: start, baseFactor: 1.2, targetDeficitKcal: 300 }],
    }, d("2026-05-30"), d("2026-06-02"), d("2026-06-02"));
    expect(out.map((x) => x.date)).toEqual(["2026-06-01", "2026-06-02"]);
    // BMR 1730 (Alter 40), Aktivität 7 × 1730/24 = 504,58, TDEE = round(2076 + 504,58) = 2581
    expect(out[0]).toMatchObject({ tdee: 2581, intakeKcal: 2000, balance: -581, minIntake: 1530, status: "CLOSED" });
    expect(out[1]).toMatchObject({ intakeKcal: 0, status: "OPEN" });
  });
});
