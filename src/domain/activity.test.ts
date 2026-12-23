// Portiert aus ActivityTest, StepsSyncTest (Minuten, „möglicherweise doppelt“) und ActivityViewModelTest (kcal-Anzeige, BMR 1730).
import { describe, expect, it } from "vitest";
import { activityRows, parseDuration, parseSteps, stepsToMinutes, validateActivityType, walkingType } from "./activity";
import { entryNetKcal } from "./balance";
import type { ActivityEntry, ActivityType } from "./model";
import { ACTIVITY_TYPE_SEEDS } from "./seeds";
import { type LogicalDate, parseDate } from "./time";

const BMR = 1730;
const at = "2026-06-01T10:00:00.000Z";
const day = parseDate("2026-06-10");
const type = (met: number | null, id = "t", name = "T"): ActivityType => ({ id, updatedAt: at, name, met });
const walk = ACTIVITY_TYPE_SEEDS[0]!;
const entry = (id: string, typeId: string, durationMin: number, more: Partial<ActivityEntry> = {}): ActivityEntry =>
  ({ id, updatedAt: at, logicalDate: day, typeId, durationMin, source: "MANUAL", excluded: false, ...more });
const synced = (id: string, min: number, more: Partial<ActivityEntry> = {}) =>
  entry(id, walk.id, min, { source: "HEALTH_CONNECT", externalId: `steps-${day}`, ...more });

it("kcal je Eintrag; ohne Typ oder MET 0", () => {
  expect(entryNetKcal(type(3.5), 60, BMR)).toBeCloseTo(180.21, 2);
  expect(entryNetKcal(type(8), 30, BMR)).toBeCloseTo(252.29, 2);
  expect(entryNetKcal(undefined, 30, BMR)).toBe(0);
  expect(entryNetKcal(type(null), 30, BMR)).toBe(0);
});

describe("Typ prüfen", () => {
  const met = (text: string) => validateActivityType("Tanzen", text, []).errors?.met;
  it("gültig mit Komma und getrimmtem Namen", () => {
    expect(validateActivityType("  Tanzen ", "5,5", []).input).toEqual({ name: "Tanzen", met: 5.5 });
  });
  it("Name", () => {
    const all = [type(5, "a", "Tanzen")];
    expect(validateActivityType(" ", "5", []).errors).toEqual({ name: "REQUIRED" });
    expect(validateActivityType("x".repeat(61), "5", []).errors).toEqual({ name: "TOO_LONG" });
    expect(validateActivityType(" TANZEN", "5", all).errors).toEqual({ name: "DUPLICATE" });
    expect(validateActivityType("TANZEN", "5", all, "a").errors).toBeNull();
  });
  it.each([["0,9", "OUT_OF_RANGE"], ["1", undefined], ["23.0", undefined], ["23,1", "OUT_OF_RANGE"], ["", "REQUIRED"], ["abc", "INVALID"], ["-3", "INVALID"]])(
    "MET %j → %s", (text, error) => expect(met(text)).toBe(error));
});

it.each([["0", "OUT_OF_RANGE"], ["1", 1], ["600", 600], ["601", "OUT_OF_RANGE"], ["30,5", "INVALID"], [" 30 ", 30], ["", "REQUIRED"]])(
  "Dauer %j → %s", (text, result) => expect(parseDuration(text)).toBe(result));

describe("Schritte", () => {
  it.each([["8234", 8234], ["8.234", 8234], ["100.000", 100_000], ["100.001", "OUT_OF_RANGE"], ["8.23", "INVALID"], ["0", "OUT_OF_RANGE"], ["", "REQUIRED"]])(
    "Eingabe %j → %s", (text, result) => expect(parseSteps(text)).toBe(result));
  it.each([[3000, 0], [3049, 0], [3050, 1], [8234, 52], [2000, 0]])("%d Schritte über Sockel 3000 = %d min", (steps, min) =>
    expect(stepsToMinutes(steps, 3000)).toBe(min));
  it("Typ „Gehen“ über Kennung, sonst feste Id, sonst Name", () => {
    const own = { ...type(4, "w"), hcExerciseType: 79 };
    expect(walkingType([{ ...walk, hcExerciseType: null }, own])?.id).toBe("w");
    expect(walkingType([type(4), { ...walk, hcExerciseType: null }])?.id).toBe(walk.id);
    expect(walkingType([type(4), { ...type(3.5, "neu"), name: " gehen " }])?.id).toBe("neu");
    expect(walkingType([type(4)])).toBeUndefined();
  });
});

describe("Tagesliste", () => {
  const rows = (...entries: ActivityEntry[]) => activityRows(entries, ACTIVITY_TYPE_SEEDS, BMR);
  it("60 min Gehen = 202 kcal, 30 min Rad = 252 kcal; ohne Grundumsatz keine Werte", () => {
    expect(rows(entry("a", walk.id, 60)).rows[0]!.kcal).toBe(202);
    expect(rows(entry("a", ACTIVITY_TYPE_SEEDS[2]!.id, 30)).sumKcal).toBe(252);
    expect(activityRows([entry("a", walk.id, 60)], ACTIVITY_TYPE_SEEDS, null)).toMatchObject({ sumKcal: null, rows: [{ kcal: null }] });
  });
  it("Summe wird erst am Ende gerundet", () => {
    // 1 min Gehen = 3,36 kcal: einzeln gerundet 3 × 3 = 9, richtig sind 10.
    expect(rows(entry("a", walk.id, 1), entry("b", walk.id, 1), entry("c", walk.id, 1)).sumKcal).toBe(10);
  });
  it("ausgeschlossene Schritte zählen nicht", () => {
    expect(rows(synced("s", 60)).sumKcal).toBe(202);
    expect(rows(synced("s", 60, { excluded: true }))).toMatchObject({ sumKcal: 0, rows: [{ kcal: null }] });
  });
  it("sortiert nach letzter Änderung", () => {
    const later = "2026-06-10T17:00:00.000Z";
    expect(rows(entry("a", "t", 1, { updatedAt: later }), entry("c", "t", 1), entry("b", "t", 1)).rows.map((r) => r.entry.id)).toEqual(["b", "c", "a"]);
  });
  it("„möglicherweise doppelt“ nur bei Schritten mit eigenem Eintrag desselben Typs am selben Tag", () => {
    const flags = (...e: ActivityEntry[]) => Object.fromEntries(rows(...e).rows.map((r) => [r.entry.id, r.possiblyDouble]));
    expect(flags(synced("s", 60), entry("m", walk.id, 30))).toEqual({ s: true, m: false });
    expect(flags(synced("s", 60))).toEqual({ s: false });
    expect(flags(synced("s", 60), entry("m", "jog", 30))).toEqual({ s: false, m: false });
    expect(flags(synced("s", 60), entry("m", walk.id, 30, { logicalDate: "2026-06-09" as LogicalDate }))).toEqual({ s: false, m: false });
    expect(flags(entry("a", walk.id, 30), entry("b", walk.id, 30))).toEqual({ a: false, b: false });
    // PWA: von Hand eingetragene Schritte
    expect(flags(entry("p", walk.id, 52, { steps: 8234 }), entry("m", walk.id, 30))).toEqual({ p: true, m: false });
  });
});
