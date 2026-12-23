// Portiert aus core-data/src/test/.../backup (Roundtrip, Merge, Validation, SafetyBackup, NoSecret, Migration, Composition, DrinkTaps,
// DishOrigin, DrinkFavorite). Je Fall gibt es ein lokales „Gerät“ und eine Importdatei aus einem zweiten.

import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import {
  type ActivityEntry, type ActivityType, type AppSettings, type DayRecord, type Dish, type DrinkType, type IntakeEntry, type MealComposition,
  type Profile, type SettingsPeriod, type WeightMeasurement, DEFAULT_SETTINGS,
} from "../domain/model";
import { parseDate } from "../domain/time";
import { BackupImportError, type ImportMode, backupDueDays, deleteAllData, exportJson, importBackup, previewBackup } from "./backup";
import { type BackupMigrator, migrate } from "./backupFormat";
import { KilocoachDb, loadSettings, saveSettings } from "./db";
import { seedIfEmpty } from "./seed";

const NOW = Date.parse("2025-07-01T12:00:00Z");
const older = "06-01T00:00:00";
const newer = "06-02T00:00:00";
const at = (s: string) => new Date(`2025-${s}Z`).toISOString();
const day = (s: string) => parseDate(`2025-${s}`);

let n = 0;
const device = () => new KilocoachDb(`backup-${n++}`);
type Fill = (d: KilocoachDb) => Promise<unknown>;
const fileFrom = async (fill: Fill) => {
  const d = device();
  await fill(d);
  return exportJson(d, NOW);
};

const dish = (id: string, name: string, updated: string, more: Partial<Dish> = {}): Dish =>
  ({ id, updatedAt: at(updated), name, kcal: 300, lastUsedAt: null, composition: null, origin: "MANUAL", favorite: false, ...more });
const drink = (id: string, name: string, updated: string, more: Partial<DrinkType> = {}): DrinkType =>
  ({ id, updatedAt: at(updated), name, kcalPerLiter: 400, amountsMl: [200, 330, 500], favorite: false, ...more });
const type = (id: string, name: string, updated: string, met: number | null = 5): ActivityType =>
  ({ id, updatedAt: at(updated), name, met, hcExerciseType: null });
const intake = (id: string, d: string, more: Partial<IntakeEntry> = {}): IntakeEntry => ({
  id, updatedAt: at(older), logicalDate: day(d), timestamp: at(`${d}T12:00:00`), name: `Essen ${id}`, kcal: 100, source: "MANUAL",
  dishId: null, drinkTypeId: null, liters: null, composition: null, drinkTaps: null, ...more,
});
const activity = (id: string, d: string, typeId: string): ActivityEntry => ({
  id, updatedAt: at(older), logicalDate: day(d), typeId, durationMin: 30, distanceKm: null, source: "MANUAL", sourceApp: null,
  externalId: null, excluded: false, steps: null,
});
const record = (id: string, d: string, updated: string, closed = true): DayRecord =>
  ({ id, updatedAt: at(updated), logicalDate: day(d), closed, closedAt: closed ? at(updated) : null });
const period = (id: string, from: string, updated: string, baseFactor = 1.35, targetDeficitKcal = 500): SettingsPeriod =>
  ({ id, updatedAt: at(updated), validFrom: day(from), baseFactor, targetDeficitKcal });
const settings = (updated: string, start: string | null, divergenceThresholdKg = 1): AppSettings =>
  ({ ...DEFAULT_SETTINGS, updatedAt: at(updated), startDate: start === null ? null : day(start), divergenceThresholdKg });
const weight = (id: string, d: string, updated: string, kg: number): WeightMeasurement =>
  ({ id, updatedAt: at(updated), logicalDate: day(d), timestamp: at(`${d}T07:00:00`), kg });
const profile = (id: string, updated: string, heightCm = 180): Profile =>
  ({ id, updatedAt: at(updated), heightCm, birthYear: 1990, sex: "FEMALE", createdDate: day("06-01") });

const seedFull: Fill = async (d) => {
  await d.profile.put(profile("p1", "06-01T08:00:00"));
  await d.weights.bulkPut([
    weight("w1", "06-01", "06-01T07:00:00", 81.5), weight("w2", "06-02", "06-02T07:00:00", 81), weight("w3", "06-03", "06-03T07:00:00", 80.5),
  ]);
  await d.dishes.bulkPut([dish("d1", "Pasta", older), dish("d2", "Suppe", older, { kcal: 150, lastUsedAt: at("06-02T12:00:00") })]);
  await d.activityTypes.bulkPut([{ ...type("t1", "Rad", older, null), hcExerciseType: 8 }, type("t2", "Sport", older, 6)]);
  await d.intake.bulkPut([intake("i1", "06-01", { dishId: "d1" }), intake("i2", "06-01"), intake("i3", "06-02"), intake("i4", "06-03")]);
  await d.activities.put(activity("a1", "06-02", "t1"));
  await d.dayRecords.bulkPut([record("r1", "06-01", "06-01T22:00:00"), record("r2", "06-02", "06-02T22:00:00", false)]);
  await d.settingsPeriods.bulkPut([period("s1", "06-01", older), period("s2", "06-15", "06-15T00:00:00", 1.4, 400)]);
  await saveSettings({
    ...settings("06-02T10:00:00", "06-01", 1.5), targetWeightKg: 72.5, portionFactorSmall: 0.5, portionFactorLarge: 1.5,
  }, d);
};

// ---- JSON-Bearbeitung ----
type Raw = Record<string, any>;
const edit = (json: string, f: (root: Raw) => void) => {
  const root = JSON.parse(json) as Raw;
  f(root);
  return JSON.stringify(root);
};
const editData = (json: string, f: (data: Raw) => void) => edit(json, (r) => f(r.data));
const editRecords = (json: string, key: string, f: (r: Raw) => void) => editData(json, (d) => d[key].forEach(f));

let local: KilocoachDb;
let target: KilocoachDb;
beforeEach(() => {
  local = device();
  target = device();
});
const run = (json: string, mode: ImportMode, d = local, now = NOW) => importBackup(json, mode, { database: d, now });
const mergeIn = async (fill: Fill) => run(await fileFrom(fill), "MERGE");
const names = async (d: KilocoachDb) => (await d.safetyBackups.toCollection().primaryKeys());

describe("Roundtrip", () => {
  it("Export, Ersetzen, Export ist byte-identisch", async () => {
    await seedFull(local);
    const first = await exportJson(local, NOW);
    const r = await run(first, "REPLACE", target);
    expect(await exportJson(target, NOW)).toBe(first);
    expect(r.perType.weights.added).toBe(3);
    expect(first).toContain('"schemaVersion": 1');
    expect(first).toContain('"exportedAt": "2025-07-01T12:00:00Z"');
  });

  it("leere Datenbank ist exportierbar", async () => {
    const first = await exportJson(local, NOW);
    await run(first, "REPLACE", target);
    expect(await exportJson(target, NOW)).toBe(first);
  });

  it("Vorschau nennt Anzahlen, Zeitraum und Version", async () => {
    const p = previewBackup(await fileFrom(seedFull));
    expect(p).toEqual({
      schemaVersion: 1, exportedAt: at("07-01T12:00:00"), dateFrom: "2025-06-01", dateTo: "2025-06-03", warnings: [], errors: [], needsMigration: false,
      counts: {
        profile: 1, weights: 3, intake: 4, dishes: 2, drinkTypes: 0, activityTypes: 2, activities: 1, dayRecords: 2, settings: 1, settingsPeriods: 2,
      },
    });
  });

  it("Export ist nach Datum und id sortiert", async () => {
    await local.intake.bulkPut([intake("b", "06-02"), intake("a", "06-02"), intake("z", "06-01")]);
    const data = JSON.parse(await exportJson(local, NOW)).data;
    expect(data.intake.map((e: Raw) => e.id)).toEqual(["z", "a", "b"]);
  });

  it("kein Feld geht verloren", async () => {
    const comp: MealComposition = {
      name: "Pasta", totalGrams: 400, portion: "ADJUSTED", editable: true, fallbackKcal: 12, portionFactor: 1.25,
      components: [{ id: "c0", name: "Spaghetti", grams: 400, kcalPer100g: 150.5, locked: true, source: "BLS", blsCode: "G1" }],
      baseline: { components: [{ id: "c0", name: "Nudeln", grams: 250, kcalPer100g: 150, locked: false, source: "AI", blsCode: null }], totalGrams: 250 },
    };
    const i = intake("i-x", "03-04", {
      updatedAt: at("03-04T05:06:07.123"), source: "DRINK", dishId: "d-x", drinkTypeId: "dt-x", liters: 0.33, composition: comp, drinkTaps: { 330: 1, 500: 2 },
    });
    const d = dish("d-x", "Käse-Spätzle", older, { lastUsedAt: at("04-06T07:08:09.456"), composition: comp, origin: "PHOTO", favorite: true });
    const dt = drink("dt-x", "Spezi", older, { amountsMl: [100, 750], favorite: true });
    const t = { ...type("t-x", "Rad", older, 7.5), hcExerciseType: 66 };
    const a: ActivityEntry = {
      ...activity("a-x", "07-08", "t-x"), distanceKm: 13.25, source: "HEALTH_CONNECT", sourceApp: "com.app.x", externalId: "ext-9", excluded: true, steps: 8234,
    };
    const s: AppSettings = {
      updatedAt: at("10-11T12:13:14.234"), startDate: day("10-12"), targetWeightKg: 69.9, divergenceThresholdKg: 2.5, portionFactorSmall: 0.6,
      portionFactorLarge: 1.7, eveningReminderEnabled: false, eveningReminderTime: "18:45", stepBaseline: 5500,
    };
    await local.intake.put(i);
    await local.dishes.put(d);
    await local.drinkTypes.put(dt);
    await local.activityTypes.put(t);
    await local.activities.put(a);
    await saveSettings(s, local);
    await run(await exportJson(local, NOW), "REPLACE", target);
    expect(await target.intake.toArray()).toEqual([i]);
    expect(await target.dishes.toArray()).toEqual([d]);
    expect(await target.drinkTypes.toArray()).toEqual([dt]);
    expect(await target.activityTypes.toArray()).toEqual([t]);
    expect(await target.activities.toArray()).toEqual([a]);
    expect(await loadSettings(target)).toEqual(s);
  });
});

describe("ältere und fehlerhafte optionale Felder", () => {
  it("fehlende Felder erhalten die Standardwerte", async () => {
    let json = await fileFrom(async (d) => {
      await d.drinkTypes.put(drink("k", "Cola", older, { amountsMl: [100], favorite: true }));
      await d.dishes.put(dish("d", "Pasta", older, { origin: "PHOTO", favorite: true }));
      await d.intake.put(intake("i", "06-01", { drinkTaps: { 500: 2 } }));
      await saveSettings({ ...settings(older, null), eveningReminderEnabled: false, eveningReminderTime: "18:45", stepBaseline: 5500 }, d);
    });
    json = editRecords(json, "drinkTypes", (r) => { delete r.amountsMl; delete r.favorite; });
    json = editRecords(json, "dishes", (r) => { delete r.origin; delete r.favorite; delete r.composition; });
    json = editRecords(json, "intake", (r) => { delete r.drinkTaps; delete r.composition; });
    json = editData(json, (d) => { delete d.settings.eveningReminderEnabled; delete d.settings.eveningReminderTime; delete d.settings.stepBaseline; });
    await run(json, "REPLACE");
    expect(await local.drinkTypes.get("k")).toMatchObject({ amountsMl: [200, 330, 500], favorite: false });
    expect(await local.dishes.get("d")).toMatchObject({ origin: "MANUAL", favorite: false, composition: null });
    expect(await local.intake.get("i")).toMatchObject({ drinkTaps: null, composition: null });
    expect(await loadSettings(local)).toMatchObject({ eveningReminderEnabled: true, eveningReminderTime: "22:00", stepBaseline: 3000 });
  });

  it("ungültige Werte werden bereinigt, nicht abgelehnt", async () => {
    let json = await fileFrom(async (d) => {
      await d.drinkTypes.put(drink("k", "Cola", older));
      await d.intake.put(intake("i", "06-01"));
    });
    json = editRecords(json, "drinkTypes", (r) => { r.amountsMl = [250, 500, 5]; });
    json = editRecords(json, "intake", (r) => { r.drinkTaps = { 500: 0, "-1": 3, x: 1 }; r.composition = "kaputt"; });
    json = editData(json, (d) => { d.settings.stepBaseline = 99999; d.settings.eveningReminderTime = "07:30"; });
    await run(json, "REPLACE");
    expect((await local.drinkTypes.get("k"))!.amountsMl).toEqual([500]);
    expect(await local.intake.get("i")).toMatchObject({ drinkTaps: null, composition: null });
    expect(await loadSettings(local)).toMatchObject({ stepBaseline: 10000, eveningReminderTime: "12:00" });
  });

  it("Altfelder von Aktivitätstypen und Einstellungen werden ignoriert", async () => {
    let json = await fileFrom(seedFull);
    json = editRecords(json, "activityTypes", (r) => { r.kind = "CYCLING"; r.kcalPerHour = 500; });
    json = editData(json, (d) => { d.settings.aiModelName = "modell-x"; });
    await run(json, "REPLACE");
    expect(await local.activityTypes.count()).toBe(2);
    expect(await loadSettings(local)).not.toHaveProperty("aiModelName");
  });
});

describe("Zusammenführen", () => {
  it("gleiche id: neuer gewinnt, Gleichstand und älter lassen lokal stehen", async () => {
    await local.dishes.bulkPut([dish("a", "Lokal A", older), dish("b", "Lokal B", newer), dish("c", "Lokal C", older)]);
    const r = await mergeIn((d) => d.dishes.bulkPut([dish("a", "Import A", newer), dish("b", "Import B", older), dish("c", "Import C", older)]));
    expect((await local.dishes.toArray()).map((d) => d.name)).toEqual(["Import A", "Lokal B", "Lokal C"]);
    expect(r.perType.dishes).toEqual({ added: 0, updated: 1, unchanged: 2 });
  });

  it("updatedAt wird in Millisekunden verglichen", async () => {
    await local.dishes.put(dish("d1", "Lokal", older));
    const file = await fileFrom((d) => d.dishes.put(dish("d1", "Import", older)));
    await run(editRecords(file, "dishes", (r) => { r.updatedAt = "2025-06-01T00:00:00.000400Z"; }), "MERGE");
    expect((await local.dishes.get("d1"))!.name).toBe("Lokal");
  });

  it("nur lokale Einträge bleiben, unbekannte kommen hinzu", async () => {
    await local.dishes.bulkPut([dish("d1", "Nur lokal", older), dish("d2", "Beide", older)]);
    const r = await mergeIn((d) => d.dishes.bulkPut([dish("d2", "Beide", older), dish("d3", "Nur Import", older)]));
    expect(await local.dishes.toCollection().primaryKeys()).toEqual(["d1", "d2", "d3"]);
    expect(r.perType.dishes).toEqual({ added: 1, updated: 0, unchanged: 1 });
  });

  it("gleicher Name behält die lokale id und schreibt Verweise um", async () => {
    await local.dishes.put(dish("local", "pizza", older));
    await local.drinkTypes.put(drink("dt-l", "cola", older));
    await local.activityTypes.put(type("t-l", "radfahren", newer));
    const r = await mergeIn(async (d) => {
      await d.dishes.put(dish("remote", "  Pizza ", newer, { kcal: 200 }));
      await d.drinkTypes.put(drink("dt-r", "Cola", newer, { kcalPerLiter: 450 }));
      await d.activityTypes.put(type("t-r", "Radfahren", older, 7.5));
      await d.intake.put(intake("i1", "06-01", { dishId: "remote", drinkTypeId: "dt-r" }));
      await d.activities.put(activity("a1", "06-01", "t-r"));
    });
    expect((await local.dishes.toArray()).map((d) => [d.id, d.kcal])).toEqual([["local", 200]]);
    expect((await local.drinkTypes.toArray()).map((d) => [d.id, d.kcalPerLiter])).toEqual([["dt-l", 450]]);
    // Älterer Import: Inhalt bleibt lokal, Verweise werden trotzdem umgeschrieben.
    expect((await local.activityTypes.toArray()).map((t) => [t.id, t.met])).toEqual([["t-l", 5]]);
    expect(await local.intake.get("i1")).toMatchObject({ dishId: "local", drinkTypeId: "dt-l" });
    expect((await local.activities.get("a1"))!.typeId).toBe("t-l");
    expect(r.warnings).toEqual([]);
  });

  it("id-Treffer hat Vorrang vor Namenstreffer", async () => {
    await local.dishes.bulkPut([dish("A", "Alpha", older), dish("B", "Beta", older)]);
    await mergeIn((d) => d.dishes.put(dish("A", "Beta", newer)));
    expect((await local.dishes.toArray()).map((d) => [d.id, d.name, d.updatedAt])).toEqual([["A", "Beta", at(newer)], ["B", "Beta", at(older)]]);
  });

  it("Verweise auf lokale Einträge gelten, andere sind verwaist", async () => {
    await local.dishes.put(dish("local-only", "Nur lokal", older));
    await local.activityTypes.put(type("t-local", "Lokal", older));
    const r = await mergeIn(async (d) => {
      await d.intake.bulkPut([intake("i1", "06-01", { dishId: "local-only" }), intake("i2", "06-01", { dishId: "nirgends" })]);
      await d.activities.bulkPut([activity("a1", "06-01", "t-local"), activity("a2", "06-01", "t-nirgends")]);
    });
    expect((await local.intake.toArray()).map((e) => e.dishId)).toEqual(["local-only", null]);
    expect((await local.activities.get("a2"))!.typeId).toBe("t-nirgends");
    expect(r.warnings).toEqual([{ code: "ORPHAN_DISH_ID", detail: "i2" }, { code: "ORPHAN_ACTIVITY_TYPE_ID", detail: "a2" }]);
  });

  it("Tagesabschlüsse werden über das Datum abgeglichen", async () => {
    await local.dayRecords.bulkPut([record("r-local", "06-01", older, false), record("r-keep", "06-02", newer)]);
    const r = await mergeIn((d) => d.dayRecords.bulkPut([record("r-remote", "06-01", newer), record("r-tie", "06-02", newer, false)]));
    expect(await local.dayRecords.orderBy("logicalDate").toArray()).toEqual([record("r-remote", "06-01", newer), record("r-keep", "06-02", newer)]);
    expect(r.perType.dayRecords).toEqual({ added: 0, updated: 1, unchanged: 1 });
  });

  it("vertauschte Datumswerte bei gleichen ids verletzen den eindeutigen Index nicht", async () => {
    await local.dayRecords.bulkPut([record("r1", "06-01", older), record("r2", "06-02", older)]);
    await mergeIn((d) => d.dayRecords.bulkPut([record("r2", "06-01", newer), record("r1", "06-02", newer)]));
    expect((await local.dayRecords.orderBy("logicalDate").toArray()).map((x) => x.id)).toEqual(["r2", "r1"]);
  });

  it("Perioden werden je validFrom zusammengeführt", async () => {
    await local.settingsPeriods.bulkPut([period("s1", "06-01", older, 1.2), period("s2", "07-01", older)]);
    const r = await mergeIn((d) => d.settingsPeriods.bulkPut([
      period("s1-remote", "06-01", newer, 1.5), period("s3", "08-01", older), period("s2-remote", "07-01", older, 1.6),
    ]));
    expect((await local.settingsPeriods.orderBy("validFrom").toArray()).map((p) => p.id)).toEqual(["s1-remote", "s2", "s3"]);
    expect(r.perType.settingsPeriods).toEqual({ added: 1, updated: 1, unchanged: 1 });
  });

  it.each([
    ["neuer mit früherem Start", older, "06-05", newer, "06-01", 2, "2025-06-01"],
    ["neuer mit späterem Start", older, "06-01", newer, "06-05", 2, "2025-06-01"],
    ["älter mit früherem Start", newer, "06-05", older, "06-01", 1, "2025-06-01"],
    ["ohne Start", older, "06-05", newer, null, 2, "2025-06-05"],
  ])("Einstellungen, Import %s", async (_, localAt, localStart, importAt, importStart, threshold, start) => {
    await saveSettings(settings(localAt, localStart, 1), local);
    const r = await mergeIn((d) => saveSettings(settings(importAt, importStart, 2), d));
    expect(await loadSettings(local)).toMatchObject({ divergenceThresholdKg: threshold, startDate: start });
    expect(r.perType.settings).toEqual({ added: 0, updated: 1, unchanged: 0 });
  });

  it("Profil: neuer gewinnt unabhängig von der id, sonst bleibt lokal", async () => {
    await local.profile.put(profile("p-local", older, 170));
    await mergeIn(async () => {});
    await mergeIn((d) => d.profile.put(profile("p-tie", older, 150)));
    expect((await local.profile.toArray()).map((p) => p.id)).toEqual(["p-local"]);
    await mergeIn((d) => d.profile.put(profile("p-remote", newer, 181)));
    expect((await local.profile.toArray()).map((p) => [p.id, p.heightCm])).toEqual([["p-remote", 181]]);
  });

  it("dieselbe Datei zweimal ändert nichts", async () => {
    const file = await fileFrom(seedFull);
    await run(file, "MERGE");
    const before = await exportJson(local, NOW);
    const r = await run(file, "MERGE");
    expect(await exportJson(local, NOW)).toBe(before);
    for (const x of Object.values(r.perType)) expect(x).toMatchObject({ added: 0, updated: 0 });
  });
});

it("Ersetzen behält nur die Daten der Datei", async () => {
  await seedFull(local);
  const file = await fileFrom(async (d) => {
    await d.dishes.put(dish("x", "Nur Import", newer));
    await saveSettings(settings(newer, "06-10", 2), d);
  });
  const r = await run(file, "REPLACE");
  expect(await exportJson(local, NOW)).toBe(file);
  expect(await local.dishes.toCollection().primaryKeys()).toEqual(["x"]);
  expect(await local.intake.count()).toBe(0);
  expect(r.perType.dishes).toEqual({ added: 1, updated: 0, unchanged: 0 });
});

describe("ungültige Dateien", () => {
  const cases: [string, string, (valid: string) => string][] = [
    ["neuere Version", "NEWER_VERSION", (v) => edit(v, (r) => { r.schemaVersion = 2; })],
    ["Text", "NOT_JSON", () => "das ist kein json"],
    ["leer", "NOT_JSON", () => ""],
    ["Array", "NOT_JSON", () => "[1, 2]"],
    ["abgeschnitten", "NOT_JSON", () => '{"schemaVersion": 1'],
    ["ohne Version", "MISSING_SCHEMA_VERSION", (v) => edit(v, (r) => { delete r.schemaVersion; })],
    ["Version als Text", "MISSING_SCHEMA_VERSION", (v) => edit(v, (r) => { r.schemaVersion = "1"; })],
    ["Version 0 ohne Migration", "UNKNOWN_VERSION", (v) => edit(v, (r) => { r.schemaVersion = 0; })],
    ["negative kcal", "NEGATIVE_KCAL", (v) => editRecords(v, "intake", (r) => { r.kcal = -5; })],
    ["0 kg", "NON_POSITIVE_KG", (v) => editRecords(v, "weights", (r) => { r.kg = 0; })],
    ["doppelte id", "DUPLICATE_ID", (v) => editRecords(v, "intake", (r) => { r.id = "i1"; })],
    ["doppelter Tag", "DUPLICATE_ID", (v) => editRecords(v, "dayRecords", (r) => { r.logicalDate = "2025-06-01"; })],
    ["doppeltes validFrom", "DUPLICATE_ID", (v) => editRecords(v, "settingsPeriods", (r) => { r.validFrom = "2025-06-01"; })],
    ["unbekannte Quelle", "UNKNOWN_ENUM_VALUE", (v) => editRecords(v, "intake", (r) => { r.source = "TELEPATHIE"; })],
    ["unbekanntes Geschlecht", "UNKNOWN_ENUM_VALUE", (v) => editData(v, (d) => { d.profile.sex = "Q"; })],
    ["Name fehlt", "MISSING_FIELD", (v) => editRecords(v, "dishes", (r) => { delete r.name; })],
    ["Liste fehlt", "MISSING_FIELD", (v) => editData(v, (d) => { delete d.intake; })],
    ["Einstellungen fehlen", "MISSING_FIELD", (v) => editData(v, (d) => { delete d.settings; })],
    ["Datum unlesbar", "INVALID_VALUE", (v) => editRecords(v, "weights", (r) => { r.logicalDate = "gestern"; })],
    ["30. Februar", "INVALID_VALUE", (v) => editRecords(v, "weights", (r) => { r.timestamp = "2025-02-30T12:00:00Z"; })],
    ["Zeitstempel unlesbar", "INVALID_VALUE", (v) => editRecords(v, "weights", (r) => { r.timestamp = "12:00"; })],
    ["kcal als Text", "INVALID_VALUE", (v) => editRecords(v, "intake", (r) => { r.kcal = "viel"; })],
    ["kcal mit Komma", "INVALID_VALUE", (v) => editRecords(v, "intake", (r) => { r.kcal = 1.5; })],
    ["negative Dauer", "INVALID_VALUE", (v) => editRecords(v, "activities", (r) => { r.durationMin = -1; })],
    ["exportedAt unlesbar", "INVALID_VALUE", (v) => edit(v, (r) => { r.exportedAt = "heute"; })],
  ];
  it.each(cases)("%s → %s, ohne Änderung und ohne Sicherheits-Backup", async (_, code, change) => {
    const json = change(await fileFrom(seedFull));
    await local.dishes.put(dish("local", "Lokal", older));
    const before = await exportJson(local, NOW);
    expect(previewBackup(json).errors.map((e) => e.code)).toContain(code);
    for (const mode of ["REPLACE", "MERGE"] as const) await expect(run(json, mode)).rejects.toBeInstanceOf(BackupImportError);
    expect(await exportJson(local, NOW)).toBe(before);
    expect(await names(local)).toEqual([]);
  });

  it("die Fehlermeldung nennt den Eintrag", async () => {
    const json = editRecords(await fileFrom(seedFull), "intake", (r) => { if (r.id === "i2") r.kcal = -5; });
    expect(previewBackup(json).errors).toEqual([{ code: "NEGATIVE_KCAL", detail: "intake[i2].kcal" }]);
  });

  it("verwaiste Verweise sind nur Warnungen", async () => {
    let json = editRecords(await fileFrom(seedFull), "intake", (r) => {
      if (r.id === "i1") r.dishId = "ghost";
      if (r.id === "i2") r.drinkTypeId = "ghost";
    });
    json = editRecords(json, "activities", (r) => { r.typeId = "ghost"; });
    const p = previewBackup(json);
    expect(p.errors).toEqual([]);
    expect(p.warnings.map((w) => [w.code, w.detail])).toEqual([
      ["ORPHAN_DISH_ID", "i1"], ["ORPHAN_DRINK_TYPE_ID", "i2"], ["ORPHAN_ACTIVITY_TYPE_ID", "a1"],
    ]);
    expect((await run(json, "REPLACE")).warnings).toEqual(p.warnings);
    expect((await local.activities.get("a1"))!.typeId).toBe("ghost");
  });
});

describe("Sicherheits-Backup", () => {
  it("enthält den Stand vor dem Import, der Name ist UTC", async () => {
    await seedFull(local);
    const now = Date.parse("2025-06-01T22:30:15.123Z");
    const before = await exportJson(local, now);
    const r = await run(await fileFrom((d) => d.dishes.put(dish("x", "Neu", newer))), "REPLACE", local, now);
    expect(r.safetyBackupName).toBe("kilocoach-backup-20250601-223015123.json");
    expect((await local.safetyBackups.get(r.safetyBackupName))!.json).toBe(before);
  });

  it("die neuesten fünf bleiben", async () => {
    const file = await fileFrom(seedFull);
    const all: string[] = [];
    for (let i = 0; i < 6; i++) all.push((await run(file, i % 2 ? "MERGE" : "REPLACE", local, NOW + i * 1000)).safetyBackupName);
    expect(await names(local)).toEqual(all.slice(1));
  });

  it("scheitert das Schreiben, bleibt der alte Stand vollständig", async () => {
    await seedFull(local);
    const before = await exportJson(local, NOW);
    local.settingsPeriods.hook("creating", () => { throw new Error("Speicher voll"); });
    await expect(run(await fileFrom(seedFull), "REPLACE")).rejects.toThrow();
    expect(await exportJson(local, NOW)).toBe(before);
    expect(await names(local)).toEqual([]);
  });

  it("der API-Key gelangt in keine Sicherung und übersteht das Ersetzen", async () => {
    await seedFull(local);
    await local.kv.put({ key: "openrouterKey", value: "sk-or-SECRET123" });
    const json = await exportJson(local, NOW);
    const r = await run(json, "REPLACE");
    for (const text of [json, (await local.safetyBackups.get(r.safetyBackupName))!.json]) expect(text).not.toMatch(/SECRET123|openrouter/);
    expect((await local.kv.get("openrouterKey"))!.value).toBe("sk-or-SECRET123");
  });
});

it("Sicherung ist 14 Tage nach dem letzten Export fällig, sonst nach dem Anlegen des Profils", () => {
  const created = day("06-01");
  expect(backupDueDays(null, day("06-14"), created)).toBeNull();
  expect(backupDueDays(null, day("06-15"), created)).toBe(14);
  expect(backupDueDays(day("06-10"), day("06-20"), created)).toBeNull();
  expect(backupDueDays(day("06-10"), day("06-30"), created)).toBe(20);
});

describe("Migrationskette", () => {
  const mealsToIntake: BackupMigrator = {
    fromVersion: 0,
    migrate: (root) => {
      const { meals, ...data } = root.data as Raw;
      return { ...root, data: { ...data, intake: meals } };
    },
  };
  const legacy = async () => edit(await fileFrom(seedFull), (r) => {
    r.schemaVersion = 0;
    r.data.meals = r.data.intake;
    delete r.data.intake;
  });

  it("hebt alte Dateien an", async () => {
    const json = await legacy();
    expect(previewBackup(json, [mealsToIntake])).toMatchObject({ errors: [], needsMigration: true, schemaVersion: 0, counts: { intake: 4 } });
    await importBackup(json, "REPLACE", { database: local, now: NOW, migrators: [mealsToIntake] });
    expect(await local.intake.count()).toBe(4);
  });

  it("meldet einen gescheiterten Migrator und fehlende Glieder", async () => {
    const broken: BackupMigrator = { fromVersion: 0, migrate: () => { throw new Error("kaputt"); } };
    expect(previewBackup(await legacy(), [broken]).errors[0]!.code).toBe("MIGRATION_FAILED");
    expect(migrate({}, -1, [mealsToIntake])).toBeNull();
    expect(migrate({}, 0)).toBeNull();
  });
});

it("Alle Daten löschen: wie frisch installiert, auch ohne Keys und Sicherheits-Backups", async () => {
  const d = device();
  await seedFull(d);
  await importBackup(await exportJson(d, NOW), "REPLACE", { database: d, now: NOW });
  await d.kv.bulkPut([{ key: "openrouter_api_key", value: "geheim" }, { key: "lastExportAt", value: NOW }]);
  const fresh = device();
  await seedIfEmpty(fresh);
  await deleteAllData(d);
  for (const table of d.tables) expect(await table.toArray(), table.name).toEqual(await fresh.table(table.name).toArray());
});
