// Portiert aus UpdateSettingsPeriodTest, SettingsViewModelTest, TargetViewModelTest und ObserveDeficitLimitsTest.
import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { type IntakeEntry, DEFAULT_SETTINGS } from "../domain/model";
import { ACTIVITY_TYPE_SEEDS } from "../domain/seeds";
import { deficitLimit } from "../domain/settings";
import { minusDays, parseDate as d } from "../domain/time";
import { setSteps } from "./activity";
import { loadDaySummaries } from "./days";
import { KilocoachDb, loadSettings, saveSettings } from "./db";
import { setTargetDeficit, setTargetWeight, stepBaseFactor, stepPortion, stepStepBaseline } from "./settings";

const T0 = "2026-06-01T10:00:00.000Z";
const T1 = "2026-06-10T10:00:00.000Z";
const start = d("2026-06-01");
const today = d("2026-06-10");
let n = 0;
let database: KilocoachDb;
const ctx = { get database() { return database; }, now: Date.parse(T1) };
const first = { id: "p1", updatedAt: T0, validFrom: start, baseFactor: 1.2, targetDeficitKcal: 300 };
beforeEach(async () => {
  database = new KilocoachDb(`settings-${n++}`);
  await saveSettings({ ...DEFAULT_SETTINGS, updatedAt: T0, startDate: start }, database);
  await database.settingsPeriods.put(first);
  await database.profile.put({ id: "pr", updatedAt: T0, heightCm: 180, birthYear: 1986, sex: "MALE", createdDate: start });
  await database.weights.put({ id: "w", updatedAt: T0, logicalDate: start, timestamp: T0, kg: 80 });
});
const periods = async () => (await database.settingsPeriods.orderBy("validFrom").toArray()).map((p) => [p.validFrom, p.baseFactor, p.targetDeficitKcal]);

describe("Basisfaktor und Zieldefizit", () => {
  it("gelten ab heute; eine zweite Änderung am selben Tag ersetzt die Periode", async () => {
    await stepBaseFactor(today, 1, ctx);
    expect(await periods()).toEqual([[start, 1.2, 300], [today, 1.25, 300]]);
    await setTargetDeficit(today, 250, ctx);
    expect(await periods()).toEqual([[start, 1.2, 300], [today, 1.25, 250]]);
  });
  it("ohne Änderung wird nicht geschrieben", async () => {
    await setTargetDeficit(today, 300, ctx);
    expect(await database.settingsPeriods.toArray()).toEqual([first]);
  });
  it("dreimal minus ab 1,20 ergibt genau 1,05, auch gleichzeitig; Grenzen 1,00 und 1,60", async () => {
    await Promise.all([1, 2, 3].map(() => stepBaseFactor(today, -1, ctx)));
    expect(await periods()).toEqual([[start, 1.2, 300], [today, 1.05, 300]]);
    for (let i = 0; i < 3; i++) await stepBaseFactor(today, -1, ctx);
    expect((await periods())[1]![1]).toBe(1);
    for (let i = 0; i < 15; i++) await stepBaseFactor(today, 1, ctx);
    expect((await periods())[1]![1]).toBe(1.6);
  });
  it("ungültiges Defizit oder fehlende Periode: Fehler", async () => {
    for (const kcal of [75, 525, 110, NaN]) await expect(setTargetDeficit(today, kcal, ctx)).rejects.toThrow(RangeError);
    await database.settingsPeriods.clear();
    await expect(stepBaseFactor(today, 1, ctx)).rejects.toThrow("Keine Einstellungsperiode");
  });
  it("vergangene Tage bleiben gleich: 2076 vorher, heute mit 1,30 sind es 2249", async () => {
    const past = d("2026-06-05");
    const load = (date = past) => loadDaySummaries(date, date, today, { database });
    const before = await load();
    await stepBaseFactor(today, 1, ctx);
    await stepBaseFactor(today, 1, ctx);
    expect(await load()).toEqual(before);
    expect(before[0]!.tdee).toBe(2076);
    expect((await load(today))[0]!.tdee).toBe(2249);
  });
});

describe("Zielgewicht", () => {
  const saved = async () => (await loadSettings(database))!;
  it("bei 180 cm ab 60,0 kg, ohne Obergrenze; null löscht", async () => {
    for (const kg of [75, 81, 150, 60]) {
      await setTargetWeight(kg, ctx);
      expect(await saved()).toMatchObject({ targetWeightKg: kg, updatedAt: T1, startDate: start });
    }
    for (const kg of [59.9, NaN]) await expect(setTargetWeight(kg, ctx)).rejects.toThrow(RangeError);
    expect((await saved()).targetWeightKg).toBe(60);
    await setTargetWeight(null, ctx);
    expect((await saved()).targetWeightKg).toBeNull();
  });
});

describe("Schritte-Sockel", () => {
  const baseline = async () => (await loadSettings(database))!.stepBaseline;
  it("500er-Schritte zwischen 0 und 10.000", async () => {
    await stepStepBaseline(today, 1, ctx);
    expect(await loadSettings(database)).toMatchObject({ stepBaseline: 3500, updatedAt: T1 });
    for (let i = 0; i < 30; i++) await stepStepBaseline(today, -1, ctx);
    expect(await baseline()).toBe(0);
    for (let i = 0; i < 30; i++) await stepStepBaseline(today, 1, ctx);
    expect(await baseline()).toBe(10_000);
  });
  it("rechnet nur die Schritte von heute um und behält die Schrittzahl unter dem Sockel", async () => {
    await database.activityTypes.bulkPut([...ACTIVITY_TYPE_SEEDS]);
    const yesterday = minusDays(today, 1);
    await setSteps(yesterday, 8234, ctx);
    await setSteps(today, 3600, ctx);
    const minutes = async (date = today) => (await database.activities.where("logicalDate").equals(date).toArray()).map((e) => [e.steps, e.durationMin]);
    await stepStepBaseline(today, 1, ctx);
    expect(await minutes()).toEqual([[3600, 1]]);
    await stepStepBaseline(today, 1, ctx);
    expect(await minutes()).toEqual([[3600, 0]]);
    await stepStepBaseline(today, -1, ctx);
    await stepStepBaseline(today, -1, ctx);
    expect(await minutes()).toEqual([[3600, 6]]);
    expect(await minutes(yesterday)).toEqual([[8234, 52]]);
  });
});

describe("Obergrenze des Zieldefizits", () => {
  const now = d("2026-06-20");
  const limit = async () => deficitLimit(await loadDaySummaries(minusDays(now, 20), now, now, { database }), now);
  const close = (date: string, kcal = 2000) => database.intake.put({
    id: `i${date}`, updatedAt: T0, logicalDate: d(date), timestamp: T0, name: "x", kcal, source: "MANUAL", dishId: null, drinkTypeId: null, liters: null,
  } as IntakeEntry);
  const jog = (date: string) => database.activities.put({
    id: `a${date}`, updatedAt: T0, logicalDate: d(date), typeId: "met8", durationMin: 60, distanceKm: null, source: "MANUAL", sourceApp: null,
    externalId: null, excluded: false, steps: null,
  });
  // Frau, 165 cm, 70 kg, 40 Jahre: ohne Aktivität 450, mit Joggen steigt das Mittel über 500.
  const woman = async () => {
    await database.profile.put({ id: "pr", updatedAt: T0, heightCm: 165, birthYear: 1986, sex: "FEMALE", createdDate: start });
    await database.weights.put({ id: "w", updatedAt: T0, logicalDate: start, timestamp: T0, kg: 70 });
  };
  beforeEach(() => database.activityTypes.put({ id: "met8", updatedAt: T0, name: "Joggen", met: 8 }));

  it("drei abgeschlossene Tage mit 2076 ergeben 500", async () => {
    for (const date of ["2026-06-15", "2026-06-16", "2026-06-17"]) await close(date);
    expect(await limit()).toEqual({ valueKcal: 500, locked: false });
  });
  it("ohne Historie und mit offenen oder ungültigen Tagen 450", async () => {
    await woman();
    expect(await limit()).toEqual({ valueKcal: 450, locked: false });
    await close("2026-06-15");
    await jog("2026-06-16");
    await close("2026-06-17", 100);
    await jog("2026-06-17");
    expect(await limit()).toEqual({ valueKcal: 450, locked: false });
  });
  it.each([["2026-06-06", 450], ["2026-06-07", 500]])("14-Tage-Fenster: %s ergibt %d", async (date, expected) => {
    await woman();
    await close(date);
    await jog(date);
    expect(await limit()).toEqual({ valueKcal: expected, locked: false });
  });
  it("ohne Profil kein Wert", async () => {
    await database.profile.clear();
    expect(await limit()).toBeNull();
  });
});

it("Portionsgrößen: 5-%-Schritte in den Grenzen", async () => {
  const portions = async () => {
    const s = (await loadSettings(database))!;
    return [s.portionFactorSmall, s.portionFactorLarge];
  };
  await stepPortion("small", 1, ctx);
  await stepPortion("large", -1, ctx);
  expect(await portions()).toEqual([0.8, 1.2]);
  for (let i = 0; i < 8; i++) {
    await stepPortion("small", 1, ctx);
    await stepPortion("large", -1, ctx);
  }
  expect(await portions()).toEqual([0.95, 1.05]);
});
