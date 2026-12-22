// Gewicht erfassen, bearbeiten und löschen [G1], D-72, D-79, portiert aus SaveWeightMeasurement und DeleteWeightMeasurement.

import type { WeightMeasurement } from "../domain/model";
import { type LogicalDate, deviceZone, logicalDayOf, zonedInstant } from "../domain/time";
import { kgError, roundKg, weightDateError } from "../domain/weight";
import { type KilocoachDb, db, loadSettings } from "./db";

interface Context { database?: KilocoachDb; now?: number; zone?: string }

/** Die Messung am Starttag ist das Startgewicht und bleibt. */
export const canDeleteWeight = (m: WeightMeasurement, startDate: LogicalDate | null): boolean => m.logicalDate !== startDate;

/** Neue Messung: Zeitstempel ist heute die aktuelle Zeit, sonst 12:00 Ortszeit. Am Starttag wird die Startmessung ersetzt. */
export async function addWeight(date: LogicalDate, kg: number, { database = db, now = Date.now(), zone = deviceZone() }: Context = {}): Promise<void> {
  if (kgError(kg)) throw new RangeError("Ungültiges Gewicht");
  const today = logicalDayOf(now, zone);
  await database.transaction("rw", database.weights, database.kv, async () => {
    const startDate = (await loadSettings(database))?.startDate ?? null;
    if (weightDateError(date, startDate, today)) throw new RangeError("Ungültiges Datum");
    const sameDay = date === startDate ? await database.weights.where("logicalDate").equals(date).sortBy("timestamp") : [];
    await database.weights.put({
      id: sameDay.at(-1)?.id ?? crypto.randomUUID(),
      updatedAt: new Date(now).toISOString(),
      logicalDate: date,
      timestamp: new Date(date === today ? now : zonedInstant(date, 12, 0, zone)).toISOString(),
      kg: roundKg(kg),
    });
  });
}

/** Ändert nur das Gewicht, der Tag bleibt. */
export async function editWeight(id: string, kg: number, { database = db, now = Date.now() }: Context = {}): Promise<void> {
  if (kgError(kg)) throw new RangeError("Ungültiges Gewicht");
  const updated = await database.weights.where("id").equals(id).modify({ kg: roundKg(kg), updatedAt: new Date(now).toISOString() });
  if (updated === 0) throw new RangeError("Messung nicht gefunden");
}

/** Löscht und liefert die Messung, damit [restoreWeight] sie unverändert wiederherstellen kann. */
export async function deleteWeight(id: string, { database = db }: Context = {}): Promise<WeightMeasurement> {
  return database.transaction("rw", database.weights, database.kv, async () => {
    const m = await database.weights.get(id);
    if (!m) throw new RangeError("Messung nicht gefunden");
    if (!canDeleteWeight(m, (await loadSettings(database))?.startDate ?? null)) throw new RangeError("Startmessung kann nicht gelöscht werden");
    await database.weights.delete(id);
    return m;
  });
}

export async function restoreWeight(m: WeightMeasurement, { database = db }: Context = {}): Promise<void> {
  await database.weights.put(m);
}
