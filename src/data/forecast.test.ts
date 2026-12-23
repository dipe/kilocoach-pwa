// Portiert aus ObserveForecastTest.
import "fake-indexeddb/auto";
import { beforeEach, expect, it } from "vitest";
import { DEFAULT_SETTINGS, type IntakeEntry } from "../domain/model";
import { parseDate, plusDays } from "../domain/time";
import { KilocoachDb, saveSettings } from "./db";
import { loadForecast } from "./forecast";

const T0 = "2026-06-01T10:00:00.000Z";
const start = parseDate("2026-06-01");
const today = parseDate("2026-06-20");
let n = 0;
let database: KilocoachDb;
beforeEach(async () => {
  database = new KilocoachDb(`forecast-${n++}`);
  await saveSettings({ ...DEFAULT_SETTINGS, startDate: start, targetWeightKg: 75 }, database);
  await database.settingsPeriods.put({ id: "p", updatedAt: T0, validFrom: start, baseFactor: 1.2, targetDeficitKcal: 300 });
  await database.profile.put({ id: "profile", updatedAt: T0, heightCm: 180, birthYear: 1986, sex: "MALE", createdDate: start });
  await database.weights.put({ id: "w1", updatedAt: T0, logicalDate: start, timestamp: T0, kg: 80 });
});
const eat = (from: number, to: number, kcal: (day: number) => number) => database.intake.bulkPut(
  Array.from({ length: to - from + 1 }, (_, i) => ({
    id: `m${from + i}`, updatedAt: T0, logicalDate: parseDate(`2026-06-${from + i}`), timestamp: T0, name: "Essen", kcal: kcal(from + i),
    source: "MANUAL", dishId: null, drinkTypeId: null, liters: null,
  }) as IntakeEntry),
);

it("6 abgeschlossene Tage: Plan mit Datum, Verlauf mit zu wenig Daten", async () => {
  await eat(14, 19, () => 1900);
  expect(await loadForecast(today, { database })).toEqual({
    kind: "RESULT", plan: { kind: "ON_DATE", date: plusDays(today, 129), days: 129 }, actual: { kind: "TOO_LITTLE_DATA" },
  });
});

it("7 abgeschlossene Tage: Spanne", async () => {
  await eat(13, 19, (day) => (day % 2 === 0 ? 1700 : 1900));
  const f = await loadForecast(today, { database });
  if (f.kind !== "RESULT" || f.actual.kind !== "RANGE") throw new Error(JSON.stringify(f));
  expect(f.actual.earliest <= f.actual.mid && f.actual.mid <= f.actual.latest!).toBe(true);
});

it("ohne Zielgewicht oder ohne Messung", async () => {
  await database.weights.clear();
  expect(await loadForecast(today, { database })).toEqual({ kind: "NO_MEASUREMENT" });
  await saveSettings({ ...DEFAULT_SETTINGS, startDate: start }, database);
  expect(await loadForecast(today, { database })).toEqual({ kind: "NO_TARGET" });
});
