// Portiert aus SaveWeightMeasurementTest und WeightViewModelTest (Rückgängig).
import "fake-indexeddb/auto";
import { beforeEach, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../domain/model";
import { parseDate } from "../domain/time";
import { KilocoachDb, saveSettings } from "./db";
import { addWeight, canDeleteWeight, deleteWeight, editWeight, restoreWeight } from "./weight";

const start = parseDate("2026-11-20");
const today = parseDate("2026-12-03");
const startAt = "2026-11-20T08:00:00.000Z";
const first = { id: "m0", updatedAt: startAt, logicalDate: start, timestamp: startAt, kg: 80 };
let n = 0;
let database: KilocoachDb;
beforeEach(async () => {
  database = new KilocoachDb(`weight-${n++}`);
  await saveSettings({ ...DEFAULT_SETTINGS, startDate: start }, database);
  await database.weights.put(first);
});
const ctx = (at = "2026-12-03T10:00:00Z") => ({ database, now: Date.parse(at), zone: "Europe/Berlin" });
const added = async () => (await database.weights.toArray()).find((m) => m.id !== "m0")!;

it("heute: aktuelle Zeit, gerundet", async () => {
  await addWeight(today, 79.64, ctx());
  expect(await added()).toMatchObject({ kg: 79.6, timestamp: "2026-12-03T10:00:00.000Z", logicalDate: today });
});

it("vergangener Tag: 12 Uhr Ortszeit", async () => {
  await addWeight(parseDate("2026-12-01"), 79, ctx());
  expect(await added()).toMatchObject({ timestamp: "2026-12-01T11:00:00.000Z", logicalDate: "2026-12-01" });
});

it("01:30 gehört noch zum Vortag", async () => {
  const at = "2026-12-04T00:30:00Z";
  await addWeight(today, 79, ctx(at));
  expect((await added()).timestamp).toBe("2026-12-04T00:30:00.000Z");
  await expect(addWeight(parseDate("2026-12-04"), 79, ctx(at))).rejects.toThrow(RangeError);
});

it("am Starttag wird die Startmessung ersetzt, auch nachträglich", async () => {
  await addWeight(start, 79, ctx("2026-11-20T10:00:00Z"));
  expect(await database.weights.toArray()).toMatchObject([{ id: "m0", kg: 79, timestamp: "2026-11-20T10:00:00.000Z" }]);
  await addWeight(start, 78, ctx());
  expect(await database.weights.toArray()).toMatchObject([{ id: "m0", kg: 78, timestamp: "2026-11-20T11:00:00.000Z" }]);
});

it("Bearbeiten ändert nur kg", async () => {
  await editWeight("m0", 78.44, ctx("2026-12-03T12:00:00Z"));
  expect(await database.weights.get("m0")).toEqual({ ...first, kg: 78.4, updatedAt: "2026-12-03T12:00:00.000Z" });
});

it("ungültige Eingaben werfen und schreiben nichts", async () => {
  await expect(addWeight(parseDate("2026-11-19"), 79, ctx())).rejects.toThrow("Datum");
  await expect(addWeight(parseDate("2026-12-04"), 79, ctx())).rejects.toThrow("Datum");
  await expect(addWeight(today, 29.9, ctx())).rejects.toThrow("Gewicht");
  await expect(editWeight("unbekannt", 79, ctx())).rejects.toThrow("nicht gefunden");
  expect(await database.weights.toArray()).toEqual([first]);
});

it("Startmessung ist nicht löschbar, andere schon und wiederherstellbar", async () => {
  await addWeight(today, 79, ctx());
  const other = await added();
  await expect(deleteWeight("m0", ctx())).rejects.toThrow("Startmessung");
  expect([canDeleteWeight(first, start), canDeleteWeight(other, start)]).toEqual([false, true]);
  const removed = await deleteWeight(other.id, ctx());
  expect(await database.weights.count()).toBe(1);
  await restoreWeight(removed, ctx());
  expect(await added()).toEqual(other);
});
