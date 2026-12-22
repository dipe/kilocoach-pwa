// Portiert aus ActivityTest (Use Cases) und ActivityViewModelTest; Schritte von Hand gibt es nur in der PWA.
import "fake-indexeddb/auto";
import { beforeEach, expect, it } from "vitest";
import { type ActivityEntry, DEFAULT_SETTINGS } from "../domain/model";
import { ACTIVITY_TYPE_SEEDS } from "../domain/seeds";
import { parseDate } from "../domain/time";
import {
  addActivity, deleteActivity, deleteActivityType, editActivity, lastDuration, restoreActivity, saveActivityType, setActivityCounts, setSteps,
} from "./activity";
import { exportJson, importBackup } from "./backup";
import { KilocoachDb, saveSettings } from "./db";

const day = parseDate("2026-06-08");
const [walking, , cycling] = ACTIVITY_TYPE_SEEDS.map((t) => t.id) as [string, string, string];
const T1 = "2026-06-10T17:00:00.000Z";
const T2 = "2026-06-10T18:00:00.000Z";
let n = 0;
let database: KilocoachDb;
beforeEach(async () => {
  database = new KilocoachDb(`activity-${n++}`);
  await database.activityTypes.bulkPut([...ACTIVITY_TYPE_SEEDS, { id: "gym", updatedAt: T1, name: "Gesperrt", met: null }]);
});
const ctx = (at = T1) => ({ database, now: Date.parse(at) });
const all = () => database.activities.toArray();

it("Eintrag am gewählten Tag; Typ ohne MET und ungültige Dauer schreiben nichts", async () => {
  const e = await addActivity(day, walking, 45, ctx());
  expect(e).toEqual({
    id: e.id, updatedAt: T1, logicalDate: day, typeId: walking, durationMin: 45, distanceKm: null, source: "MANUAL", sourceApp: null, externalId: null,
    excluded: false, steps: null,
  });
  await expect(addActivity(day, "gym", 30, ctx())).rejects.toThrow(RangeError);
  await expect(addActivity(day, walking, 601, ctx())).rejects.toThrow(RangeError);
  expect(await all()).toEqual([e]);
});

it("Bearbeiten ändert nur die Dauer, auch bei alten Einträgen mit Strecke; Löschen und Rückgängig", async () => {
  const old: ActivityEntry = { ...(await addActivity(day, cycling, 40, ctx())), distanceKm: 12 };
  await restoreActivity(old, ctx());
  await editActivity(old.id, 50, ctx(T2));
  const edited = { ...old, durationMin: 50, updatedAt: T2 };
  expect(await all()).toEqual([edited]);
  await deleteActivity(old.id, ctx());
  expect(await all()).toEqual([]);
  await restoreActivity(edited, ctx());
  expect(await all()).toEqual([edited]);
});

it("Vorbelegung: Dauer des letzten Eintrags dieses Typs, sonst 30; Schritte zählen nicht", async () => {
  expect(await lastDuration(walking, ctx())).toBe(30);
  await addActivity(day, walking, 45, ctx(T2));
  await addActivity(day, walking, 20, ctx(T1));
  await setSteps(day, 9000, ctx("2026-06-10T19:00:00.000Z"));
  expect(await lastDuration(walking, ctx())).toBe(45);
  expect(await lastDuration(cycling, ctx())).toBe(30);
});

it("„Zählt mit“ schaltet einen Eintrag ab und an", async () => {
  const e = await addActivity(day, walking, 45, ctx());
  await setActivityCounts(e.id, false, ctx(T2));
  expect(await all()).toEqual([{ ...e, excluded: true, updatedAt: T2 }]);
  await setActivityCounts(e.id, true, ctx(T2));
  expect((await all())[0]!.excluded).toBe(false);
});

it("Schritte: ein Eintrag je Tag, Minuten über dem eingestellten Sockel", async () => {
  await setSteps(day, 8234, ctx());
  const [first] = await all();
  expect(first).toMatchObject({ typeId: walking, steps: 8234, durationMin: 52, source: "MANUAL", externalId: null });
  await setSteps(day, 10_000, ctx(T2));
  expect(await all()).toEqual([{ ...first, steps: 10_000, durationMin: 70, updatedAt: T2 }]);
  await expect(setSteps(day, 3000, ctx())).rejects.toThrow(RangeError);
  await saveSettings({ ...DEFAULT_SETTINGS, stepBaseline: 5000 }, database);
  await setSteps(day, 10_000, ctx());
  expect((await all())[0]!.durationMin).toBe(50);
});

it("Schritte überstehen Export und Import", async () => {
  await saveSettings({ ...DEFAULT_SETTINGS, startDate: day }, database);
  await setSteps(day, 8234, ctx());
  const target = new KilocoachDb(`activity-ziel-${n}`);
  await importBackup(await exportJson(database), "REPLACE", { database: target });
  expect(await target.activities.toArray()).toEqual(await all());
});

it("Typen: anlegen, MET nachtragen (Kennung bleibt), Löschen nur ohne Einträge", async () => {
  expect((await saveActivityType("gehen", "5,5", undefined, ctx())).errors).toEqual({ name: "DUPLICATE" });
  await saveActivityType("Tanzen", "5,5", undefined, ctx());
  expect(await database.activityTypes.filter((t) => t.name === "Tanzen").first()).toMatchObject({ met: 5.5, updatedAt: T1 });
  await saveActivityType("Gesperrt", "5", "gym", ctx());
  expect((await database.activityTypes.get("gym"))?.met).toBe(5);
  await saveActivityType("Spazieren", "3", walking, ctx());
  expect(await database.activityTypes.get(walking)).toMatchObject({ name: "Spazieren", met: 3, hcExerciseType: 79 });
  await addActivity(day, walking, 20, ctx());
  expect(await deleteActivityType(walking, ctx())).toBe(false);
  expect(await deleteActivityType(cycling, ctx())).toBe(true);
  expect(await database.activityTypes.get(walking)).toBeTruthy();
  expect(await database.activityTypes.get(cycling)).toBeUndefined();
});
