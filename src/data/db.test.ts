import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { KilocoachDb } from "./db";
import { seedIfEmpty } from "./seed";

it("Seeds werden nur einmal angelegt", async () => {
  const database = new KilocoachDb("test-seed");
  await seedIfEmpty(database);
  await seedIfEmpty(database);
  expect(await database.activityTypes.count()).toBe(3);
  expect(await database.drinkTypes.count()).toBe(3);
});

it("Einträge lassen sich nach logischem Tag abfragen", async () => {
  const database = new KilocoachDb("test-intake");
  await database.intake.bulkAdd([
    { id: "a", updatedAt: "", logicalDate: "2026-06-01" as never, timestamp: "", name: "A", kcal: 500, source: "MANUAL" },
    { id: "b", updatedAt: "", logicalDate: "2026-06-02" as never, timestamp: "", name: "B", kcal: 700, source: "MANUAL" },
  ]);
  const day = await database.intake.where("logicalDate").equals("2026-06-02").toArray();
  expect(day.map((e) => e.name)).toEqual(["B"]);
});
