// Portiert aus AchievementRulesTest (Kategorien, Plaketten), WeeksUiStateTest, WeekFanSegmentsTest, WeekFanTest und WeeksViewModelTest.
import { describe, expect, it } from "vitest";
import type { DayStatus, DaySummary } from "./balance";
import { type LogicalDate, parseDate as d, mondayOf, plusDays, weekOf } from "./time";
import { type DayCell, byDate, cellTone, dayCategory, fanFill, fanSegments, fanWedges, formatWeekPeriod, isGoalReached, isWeekTended, weeksState } from "./weeks";

const mon = d("2026-11-23"); // Montag
const at = (n: number) => plusDays(mon, n);
const day = (date: LogicalDate, balance = -300, status: DayStatus = "CLOSED", targetDeficit = 300): DaySummary => ({
  date, trendKg: 80, bmr: 1730, baseFactor: 1.2, targetDeficit, activityKcal: 0, tdee: 2076, intakeKcal: 2076 + balance, minIntake: 1530, balance, status,
});
const days = (...balances: number[]) => balances.map((b, i) => day(at(i), b));
const build = (list: DaySummary[], start: LogicalDate, today: LogicalDate) => weeksState(list, start, today);

describe("Kategorien", () => {
  it.each([
    [-501, "very_large_deficit"], [-500, "goal"], [-241, "goal"], [-240, "goal"], [-239, "slight_deficit"], [-1, "slight_deficit"],
    [0, "balanced"], [1, "small_surplus"], [200, "small_surplus"], [201, "surplus"],
  ])("Ziel 300: %d ist %s", (balance, category) => expect(dayCategory(day(mon, balance))).toBe(category));
  it.each([[-80, 100, true], [-79, 100, false], [-400, 500, true], [-399, 500, false], [-100, 125, true], [-99, 125, false], [-500, 500, true], [-501, 500, false]])(
    "%d bei Ziel %d: Tagesziel %s", (balance, target, reached) => expect(isGoalReached(day(mon, balance, "CLOSED", target))).toBe(reached));
  it("ungültig ist nie Ziel, offen hat keine Kategorie", () => {
    for (const b of [-300, -650]) {
      expect(dayCategory(day(mon, b, "INVALID"))).toBe("invalid");
      expect(isGoalReached(day(mon, b, "INVALID"))).toBe(false);
    }
    expect(dayCategory(day(mon, -300, "OPEN"))).toBeNull();
    expect(isGoalReached(day(mon, -300, "OPEN"))).toBe(false);
  });
});

describe("Wochenkarten", () => {
  const three = days(-150, -120, 30);
  it("laufende Woche: ⌀ −80, Summe −240, 3 von 3", () => {
    expect(build(three, mon, at(2)).weeks[0]!.summary).toMatchObject({ avgBalance: -80, sumBalance: -240, closedDays: 3, daysInWeek: 3, enoughData: true });
  });
  it("neueste zuerst; vergangene Woche 3 von 7 mit vollem Zeitraum, laufende bis heute", () => {
    const { weeks } = build([...three, ...[3, 4, 5, 6].map((n) => day(at(n), 0, "OPEN"))], mon, at(9));
    expect(weeks.map((w) => formatWeekPeriod(w.from, w.to))).toEqual(["Mo 30.11. – Mi 02.12.", "Mo 23.11. – So 29.11."]);
    expect(weeks[1]!.summary).toMatchObject({ closedDays: 3, daysInWeek: 7, avgBalance: -80 });
  });
  it("zwei gültige und ein ungültiger Tag sind zu wenig Daten", () => {
    expect(build([...three.slice(0, 2), day(at(2), 0, "INVALID")], mon, at(8)).weeks[1]!.summary)
      .toMatchObject({ enoughData: false, closedDays: 2, daysInWeek: 7, avgBalance: null, sumBalance: null });
  });
  it("Start am Donnerstag: 4 Tage, Zeitraum ab Starttag, davor leer", () => {
    const start = at(3);
    const first = build([day(start, -100), day(at(4), 50)], start, at(10)).weeks[1]!;
    expect(first.summary.daysInWeek).toBe(4);
    expect(formatWeekPeriod(first.from, first.to)).toBe("Do 26.11. – So 29.11.");
    expect(first.cells.map((c) => c.kind)).toEqual(["empty", "empty", "empty", "deficit", "surplus", "open", "open"]);
    expect(first.cells.map((c) => c.phase)).toEqual(["before_start", "before_start", "before_start", "past", "past", "past", "past"]);
  });
  it("kumuliert: Soll −900, Ist −240, Differenz +660; Wechsel des Zieldefizits; leer", () => {
    expect(build(three, mon, at(3)).cumulative).toMatchObject({ closedDays: 3, soll: -900, ist: -240, differenz: 660 });
    expect(build([...three.slice(0, 2), day(at(2), 30, "CLOSED", 400)], mon, at(3)).cumulative.soll).toBe(-1000);
    expect(build([day(mon, 0, "OPEN")], mon, mon).cumulative).toMatchObject({ closedDays: 0, differenz: 0, avgBalance: null });
  });
  it("Beispielwoche ergibt die sieben Zellen des Konzepts", () => {
    const list = [...days(-150, 320, 0, -650), day(at(4), -900, "INVALID"), day(at(5), 0, "OPEN")];
    const { cells } = build(list, mon, at(6)).weeks[0]!;
    expect(cells.map((c) => c.kind)).toEqual(["deficit", "surplus", "balanced", "very_large_deficit", "invalid", "open", "empty"]);
    expect(cells.map((c) => c.kcal)).toEqual([-150, 320, 0, -650, -900, 0, 0]);
    expect(cells.map((c) => cellTone(c.kind))).toEqual(["deficit", "surplus", "neutral", "muted", "muted", "muted", "neutral"]);
    expect(build(days(-1, -1), mon, at(2)).weeks[0]!.cells.map((c) => c.phase)).toEqual(["past", "past", "today", "future", "future", "future", "future"]);
  });
});

describe("Plaketten", () => {
  const badges = (list: DaySummary[], today = at(7)) => build(list, mon, today).weeks.at(-1)!;
  it.each([[[-80, -80, -80], true], [[20, 20, 20], false], [[-600, -600, -600], false], [[-80, -80], false], [[-500, -500, -500], true], [[-150, -120, 270], false]])(
    "leicht im Minus bei %j: %s", (balances, expected) => expect(badges(days(...balances)).slightlyNegative).toBe(expected));
  it("Tagesziele zählen nur gültige Tage der Woche", () => {
    expect(badges(days(-261, -300, -100, -510))).toMatchObject({ goalDays: 2, slightlyNegative: true, summary: { avgBalance: -293 } });
    expect(badges([...days(-300, -300), day(at(2), -300, "INVALID"), day(at(7), -300)])).toMatchObject({ goalDays: 2, slightlyNegative: false });
    expect(badges([])).toMatchObject({ goalDays: 0, slightlyNegative: false, tended: false });
  });
  it("Woche gepflegt: 5 Tage bis gestern, auch ungültige; in Startwochen alle", () => {
    const longAgo = d("2026-01-01");
    const tended = (list: DaySummary[], start: LogicalDate, today: LogicalDate) => isWeekTended(byDate(list), mon, start, today);
    expect(tended(days(-1, -1, -1, -1, -1), longAgo, at(5))).toBe(true);
    expect(tended(days(-1, -1, -1, -1), longAgo, at(5))).toBe(false);
    expect(tended([...days(-1, -1, -1), day(at(3), -900, "INVALID"), day(at(4), -900, "INVALID")], longAgo, at(5))).toBe(true);
    expect(tended(days(-1, -1, -1, -1, -1), longAgo, at(3))).toBe(false);
    const thursday = [3, 4, 5, 6].map((n) => day(at(n)));
    expect(tended(thursday, at(3), at(6))).toBe(false);
    expect(tended(thursday, at(3), at(7))).toBe(true);
    expect(tended(thursday, at(7), at(7))).toBe(false);
  });
});

describe("Wochenfächer", () => {
  it("Füllung: Betrag durch doppeltes Zieldefizit, mindestens 0,15", () => {
    expect([[-300, 300], [300, 300], [-900, 300], [0, 300], [-10, 300], [-100, 0], [0, -5]].map(([b, t]) => fanFill(b!, t!))).toEqual([0.5, 0.5, 1, 0.15, 0.15, 1, 1]);
  });
  it("Segmente: Farbe, Umriss und heute aus der laufenden Bilanz", () => {
    const { cells } = build([day(mon, -300)], mon, at(2)).weeks[0]!;
    const segments = (balance: number, nothing = false) => fanSegments(cells as DayCell[], balance, nothing, 300);
    const outline = { tone: null, fill: 0, isToday: false };
    expect(segments(150)).toEqual([
      { tone: "deficit", fill: 0.5, isToday: false }, outline, { tone: "surplus", fill: 0.25, isToday: true }, outline, outline, outline, outline,
    ]);
    expect(segments(-2000, true)[2]).toEqual({ ...outline, isToday: true });
  });
  it("sieben gleiche Stücke auf dem Halbkreis", () => {
    const w = fanWedges(7);
    expect(w).toHaveLength(7);
    expect(w[0]!.start).toBeCloseTo(181, 6);
    expect(w[6]!.start + w[6]!.sweep).toBeCloseTo(359, 6);
    expect(fanWedges(0)).toEqual([]);
  });
});

it("Wochenbeginn über den Jahreswechsel", () => {
  const { weeks } = build([], d("2026-12-30"), d("2027-01-05"));
  expect(weeks.map((w) => [w.summary.week.week, formatWeekPeriod(w.from, w.to)])).toEqual([[1, "Mo 04.01. – Di 05.01."], [53, "Mi 30.12. – So 03.01."]]);
  expect(mondayOf(weekOf(d("2027-01-03")))).toBe("2026-12-28");
});
