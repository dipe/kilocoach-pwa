// Lädt die Tageswerte eines Zeitraums aus der Datenbank (im Original der Flow ObserveDaySummaries).

import { type DaySummary, computeDaySummaries } from "../domain/balance";
import { DEFAULT_SETTINGS } from "../domain/model";
import type { LogicalDate } from "../domain/time";
import { db, loadSettings } from "./db";

/** Leer, solange Profil, Starttag oder Gewicht fehlen. */
export async function loadDaySummaries(from: LogicalDate, to: LogicalDate, today: LogicalDate, { database = db } = {}): Promise<DaySummary[]> {
  return computeDaySummaries({
    profile: (await database.profile.toCollection().first()) ?? null,
    weights: await database.weights.toArray(),
    intake: await database.intake.where("logicalDate").between(from, to, true, true).toArray(),
    activities: await database.activities.where("logicalDate").between(from, to, true, true).toArray(),
    activityTypes: await database.activityTypes.toArray(),
    settings: (await loadSettings(database)) ?? DEFAULT_SETTINGS,
    periods: await database.settingsPeriods.toArray(),
  }, from, to, today);
}
