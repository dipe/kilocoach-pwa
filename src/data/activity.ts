// Aktivitäten und Aktivitätstypen speichern, portiert aus AddActivityEntry, DeleteActivityType und den ViewModels in feature-activity.

import {
  type ActivityTypeErrors, type ActivityTypeInput, DEFAULT_DURATION_MIN, isManualSteps, parseDuration, parseSteps, stepsToMinutes, validateActivityType, walkingType,
} from "../domain/activity";
import type { Validated } from "../domain/intake";
import { type ActivityEntry, DEFAULT_SETTINGS } from "../domain/model";
import type { LogicalDate } from "../domain/time";
import { type KilocoachDb, db, loadSettings } from "./db";

interface Context { database?: KilocoachDb; now?: number }

const newEntry = (date: LogicalDate, typeId: string, durationMin: number, updatedAt: string, steps: number | null = null): ActivityEntry => ({
  id: crypto.randomUUID(), updatedAt, logicalDate: date, typeId, durationMin, distanceKm: null, source: "MANUAL", sourceApp: null, externalId: null,
  excluded: false, steps,
});

function checkedDuration(minutes: number): number {
  if (typeof parseDuration(String(minutes)) !== "number") throw new RangeError("Ungültige Dauer");
  return minutes;
}

/** Trägt eine Aktivität ein; ein Typ ohne MET ist gesperrt, bis der Wert feststeht. */
export async function addActivity(date: LogicalDate, typeId: string, durationMin: number, { database = db, now = Date.now() }: Context = {}): Promise<ActivityEntry> {
  const entry = newEntry(date, typeId, checkedDuration(durationMin), new Date(now).toISOString());
  await database.transaction("rw", database.activities, database.activityTypes, async () => {
    if ((await database.activityTypes.get(typeId))?.met == null) throw new RangeError("Typ ist gesperrt");
    await database.activities.add(entry);
  });
  return entry;
}

/** Ändert nur die Dauer; der Typ und eine alte Strecke bleiben. */
export async function editActivity(id: string, durationMin: number, { database = db, now = Date.now() }: Context = {}): Promise<void> {
  const changes = { durationMin: checkedDuration(durationMin), updatedAt: new Date(now).toISOString() };
  if ((await database.activities.where("id").equals(id).modify(changes)) === 0) throw new RangeError("Eintrag nicht gefunden");
}

/** „Zählt mit“ für Schritte aus Health Connect. */
export async function setActivityCounts(id: string, counts: boolean, { database = db, now = Date.now() }: Context = {}): Promise<void> {
  await database.activities.where("id").equals(id).modify({ excluded: !counts, updatedAt: new Date(now).toISOString() });
}

export async function deleteActivity(id: string, { database = db }: Context = {}): Promise<void> {
  await database.activities.delete(id);
}

export async function restoreActivity(entry: ActivityEntry, { database = db }: Context = {}): Promise<void> {
  await database.activities.put(entry);
}

/** Dauer des zuletzt geänderten Eintrags dieses Typs, sonst 30. Schritte-Einträge sagen nichts über die übliche Dauer. */
export async function lastDuration(typeId: string, { database = db }: Context = {}): Promise<number> {
  const entries = await database.activities.filter((e) => e.typeId === typeId && e.steps == null).sortBy("updatedAt");
  return entries.at(-1)?.durationMin ?? DEFAULT_DURATION_MIN;
}

/**
 * Tagesschritte (nur PWA, statt Health Connect): je Tag ein Eintrag „Gehen“ mit den Minuten über dem Sockel.
 * Quelle MANUAL, damit die Android-App den Eintrag nach einem Import als eigenen erkennt und ihre Schritte nicht zusätzlich zählt.
 */
export async function setSteps(date: LogicalDate, steps: number, { database = db, now = Date.now() }: Context = {}): Promise<void> {
  if (typeof parseSteps(String(steps)) !== "number") throw new RangeError("Ungültige Schritte");
  const updatedAt = new Date(now).toISOString();
  await database.transaction("rw", database.activities, database.activityTypes, database.kv, async () => {
    const type = walkingType(await database.activityTypes.toArray());
    if (type?.met == null) throw new RangeError("Kein Typ für Schritte");
    const durationMin = stepsToMinutes(steps, (await loadSettings(database) ?? DEFAULT_SETTINGS).stepBaseline);
    if (durationMin < 1) throw new RangeError("Schritte liegen unter dem Sockel");
    const existing = (await database.activities.where("logicalDate").equals(date).toArray()).find(isManualSteps);
    await database.activities.put(existing ? { ...existing, steps, durationMin, updatedAt } : newEntry(date, type.id, durationMin, updatedAt, steps));
  });
}

/** Legt einen Typ an oder ändert ihn (`id`); schreibt nichts, wenn die Eingabe Fehler hat. */
export async function saveActivityType(
  name: string, metText: string, id?: string, { database = db, now = Date.now() }: Context = {},
): Promise<Validated<ActivityTypeInput, ActivityTypeErrors>> {
  const updatedAt = new Date(now).toISOString();
  return database.transaction("rw", database.activityTypes, async () => {
    const all = await database.activityTypes.toArray();
    const result = validateActivityType(name, metText, all, id);
    if (result.input) {
      const existing = all.find((t) => t.id === id);
      await database.activityTypes.put({ id: id ?? crypto.randomUUID(), hcExerciseType: null, ...existing, ...result.input, updatedAt });
    }
    return result;
  });
}

/** Löscht den Typ nur, wenn kein Eintrag ihn verwendet (die kcal hängen am Typ, D-75); sonst false. */
export async function deleteActivityType(id: string, { database = db }: Context = {}): Promise<boolean> {
  return database.transaction("rw", database.activityTypes, database.activities, async () => {
    if ((await database.activities.filter((e) => e.typeId === id).count()) > 0) return false;
    await database.activityTypes.delete(id);
    return true;
  });
}
