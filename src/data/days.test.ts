// Portiert aus DayCheckViewModelTest: Status und Summen eines Tages aus der Datenbank.
import "fake-indexeddb/auto";
import { beforeEach, expect, it } from "vitest";
import { DEFAULT_SETTINGS, type IntakeEntry } from "../domain/model";
import { parseDate } from "../domain/time";
import { loadDaySummaries } from "./days";
import { KilocoachDb, saveSettings } from "./db";

const T0 = "2026-06-01T10:00:00.000Z";
const start = parseDate("2026-06-01");
const yesterday = parseDate("2026-06-09");
const today = parseDate("2026-06-10");
let n = 0;
let database: KilocoachDb;
beforeEach(async () => {
  database = new KilocoachDb(`days-${n++}`);
  await saveSettings({ ...DEFAULT_SETTINGS, startDate: start }, database);
  await database.settingsPeriods.put({ id: "p", updatedAt: T0, validFrom: start, baseFactor: 1.2, targetDeficitKcal: 300 });
  await database.profile.put({ id: "profile", updatedAt: T0, heightCm: 180, birthYear: 1986, sex: "MALE", createdDate: start });
  await database.weights.put({ id: "w1", updatedAt: T0, logicalDate: start, timestamp: T0, kg: 77 });
});
const eat = (id: string, logicalDate: IntakeEntry["logicalDate"], kcal: number) => database.intake.put({
  id, updatedAt: T0, logicalDate, timestamp: T0, name: id, kcal, source: "MANUAL", dishId: null, drinkTypeId: null, liters: null,
} as IntakeEntry);
const load = async (date = yesterday) => (await loadDaySummaries(date, date, today, { database }))[0]!;

it("Vortag: ohne Einträge offen, wenig Zufuhr ungültig, nach dem Nachtrag abgeschlossen; heute bleibt offen", async () => {
  expect((await load()).status).toBe("OPEN");
  await eat("m1", yesterday, 1000);
  expect((await load()).status).toBe("INVALID");
  await eat("m2", yesterday, 600);
  expect(await load()).toMatchObject({ status: "CLOSED", intakeKcal: 1600 });
  await eat("m0", today, 1800);
  expect(await load(today)).toMatchObject({ status: "OPEN", intakeKcal: 1800 });
});

it("Aktivität geht ungerundet in den Tag ein, abgeschaltete zählt nicht", async () => {
  await database.activityTypes.put({ id: "run", updatedAt: T0, name: "Laufen", met: 9 });
  const entry = {
    id: "a1", updatedAt: T0, logicalDate: today, typeId: "run", durationMin: 19, distanceKm: null, source: "MANUAL" as const, sourceApp: null, externalId: null,
    excluded: false, steps: null,
  };
  await database.activities.bulkPut([entry, { ...entry, id: "a2", excluded: true }]);
  const { activityKcal, bmr } = await load(today);
  expect(activityKcal).toBeCloseTo((8 * bmr * 19) / 60 / 24, 6);
  expect(activityKcal % 1).not.toBe(0);
});

it("beginnt am Starttag; ohne Gewicht keine Werte", async () => {
  expect(await loadDaySummaries(parseDate("2026-05-20"), today, today, { database })).toHaveLength(10);
  await database.weights.clear();
  expect(await loadDaySummaries(start, today, today, { database })).toEqual([]);
});
