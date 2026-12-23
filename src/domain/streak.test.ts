// Portiert aus AchievementRulesTest (Serie, Marken), StreakCardStateTest und StreakStringsTest.
import { describe, expect, it } from "vitest";
import type { DayStatus, DaySummary } from "./balance";
import { STREAK_SITUATIONS, nextMilestone, pickVariant, previousMilestone, streak, streakCard } from "./streak";
import { STREAK_TEXTS } from "./streakTexts";
import { type LogicalDate, parseDate as d } from "./time";
import { byDate } from "./weeks";

const start = d("2026-06-01");
const june = (n: number) => d(`2026-06-${String(n).padStart(2, "0")}`);
const today = june(10); // Mittwoch
const day = (date: LogicalDate, balance = -300, status: DayStatus = "CLOSED"): DaySummary => ({
  date, trendKg: 80, bmr: 1730, baseFactor: 1.2, targetDeficit: 300, activityKcal: 0, tdee: 2000, intakeKcal: 2000 + balance, minIntake: 1530, balance, status,
});
const entered = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => day(june(from + i)));
const run = (list: DaySummary[], now: LogicalDate, from: LogicalDate = d("2026-01-01")) => streak(byDate(list), now, from);
const card = (list: DaySummary[], now = today, from = start) => streakCard(list, now, from)!;

describe("Serie", () => {
  it.each<[string, DaySummary[], number, ReturnType<typeof streak>]>([
    ["S1 läuft", entered(7, 9), 10, { kind: "running", days: 3 }],
    ["S2 wartet auf gestern", entered(7, 9), 11, { kind: "waiting", days: 3 }],
    ["S3 neu hinter der Lücke", entered(7, 7), 11, { kind: "fresh", days: 0 }],
    ["S4 ungültig setzt fort", [day(june(7)), day(june(8), -900, "INVALID"), day(june(9))], 10, { kind: "running", days: 3 }],
    ["S8 heute zählt nicht", [...entered(7, 8), day(june(9), -100, "OPEN")], 9, { kind: "running", days: 2 }],
    ["S11 Lücke trennt", [...entered(7, 8), day(june(10))], 11, { kind: "running", days: 1 }],
    ["S12 Nachtrag", entered(7, 10), 11, { kind: "running", days: 4 }],
    ["unsortiert mit Zukunft", [day(june(9)), day(june(7)), day(june(8)), day(june(12))], 10, { kind: "running", days: 3 }],
    ["leer", [], 10, { kind: "fresh", days: 0 }],
  ])("%s", (_, list, now, expected) => expect(run(list, june(now))).toEqual(expected));
  it("S5 bis S7: nie vor dem Starttag, am Starttag keine", () => {
    expect(run(entered(8, 9), today, june(9))).toEqual({ kind: "running", days: 1 });
    expect(run(entered(8, 8), today, june(9))).toEqual({ kind: "fresh", days: 0 });
    expect(run([], today, today)).toBeNull();
    expect(run([], june(9), today)).toBeNull();
  });
  it("Marken", () => {
    expect([0, 2, 3, 13, 14, 100, 101, 250].map((n) => [previousMilestone(n), nextMilestone(n)]))
      .toEqual([[0, 3], [0, 3], [3, 7], [7, 14], [14, 30], [100, 200], [100, 200], [200, 300]]);
  });
});

describe("Karte", () => {
  it("am Starttag ausgeblendet", () => expect(streakCard([day(start, 0, "OPEN")], start, start)).toBeNull());
  it("Zeile: gestern, sonst wartende oder neue Serie", () => {
    expect(card(entered(5, 9))).toMatchObject({ days: 5, situation: "goal" });
    const waiting = card([...entered(5, 8), day(june(9), 0, "OPEN")]);
    expect(waiting).toMatchObject({ days: 4, situation: "waiting" });
    expect(waiting.text).toContain("4 Tagen");
    expect(card([...entered(8, 8), day(june(9), 0, "OPEN")]).text).toContain("1 Tag");
    expect(card(entered(3, 3))).toMatchObject({ days: 0, situation: "fresh" });
  });
  it.each<[number, DayStatus, string, string | null]>([
    [-300, "CLOSED", "goal", null], [-120, "CLOSED", "slight_deficit", null], [0, "CLOSED", "balanced", null], [80, "CLOSED", "small_surplus", "+80 kcal"],
    [320, "CLOSED", "surplus", "+320 kcal"], [-650, "CLOSED", "very_large_deficit", "−650 kcal"], [-900, "INVALID", "invalid", null],
  ])("gestern %d (%s): %s", (balance, status, situation, number) => {
    const c = card([...entered(5, 8), day(june(9), balance, status)]);
    expect(c.situation).toBe(situation);
    if (number) expect(c.text).toContain(number);
    expect(c.text).not.toContain("{}");
  });
  it("Balken zwischen den Marken", () => {
    expect(card(entered(1, 9))).toMatchObject({ days: 9, previous: 7, next: 14, progress: 2 / 7 });
    expect(card(entered(1, 12), june(13))).toMatchObject({ days: 12, progress: 5 / 7 });
  });
  it("Kette Mo bis So", () => {
    const { chain } = card([...entered(3, 7), day(june(8), 0, "OPEN"), day(june(9), 100)]);
    expect(chain.map((c) => c.date)).toEqual([8, 9, 10, 11, 12, 13, 14].map(june));
    expect(chain.map((c) => c.phase)).toEqual(["past", "past", "today", "future", "future", "future", "future"]);
    expect(chain.slice(0, 2).map((c) => c.kind)).toEqual(["open", "surplus"]);
    expect(card(entered(3, 3), june(4), june(3)).chain.slice(0, 4).map((c) => c.phase)).toEqual(["before_start", "before_start", "past", "today"]);
  });
  it("Woche gepflegt ab 5 von 7", () => {
    expect(card(entered(8, 12), june(14)).tended).toBe(true);
    expect(card(entered(8, 11), june(14)).tended).toBe(false);
  });
});

describe("Texte", () => {
  it("Variantenwahl bleibt im Bereich", () => {
    expect([[20_000, 5], [20_004, 5], [20_007, 4], [20_001, 5], [20_005, 5], [-7, 3]].map(([s, c]) => pickVariant(s!, c!))).toEqual([0, 4, 3, 1, 0, 2]);
  });
  it("Platzhalter passen zur Situation", () => {
    for (const s of STREAK_SITUATIONS) {
      expect(STREAK_TEXTS[s].length).toBeGreaterThan(0);
      const withNumber = ["running", "waiting", "slight_deficit", "surplus", "very_large_deficit", "small_surplus"].includes(s);
      for (const text of STREAK_TEXTS[s]) {
        if (!withNumber) expect(text).not.toContain("{}");
        expect(text).not.toMatch(/%|<|\\/);
      }
    }
  });
  it("kein Lob bei sehr großem Defizit und ungültigem Tag, nirgends „verloren“", () => {
    for (const text of [...STREAK_TEXTS.very_large_deficit, ...STREAK_TEXTS.invalid]) expect(text).not.toMatch(/Ziel|stark|Stark|Schön|[Ww]eiter so|Cheatday/);
    expect(Object.values(STREAK_TEXTS).flat().filter((t) => t.includes("verloren"))).toEqual([]);
  });
});
