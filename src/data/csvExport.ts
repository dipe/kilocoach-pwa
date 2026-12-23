// CSV-Export aus der Datenbank: Tage vom Starttag bis heute, dazu alle Mahlzeiten, Aktivitäten und Gewichte.

import { csvFiles, zipFiles } from "../domain/csv";
import { deviceZone, logicalDayOf } from "../domain/time";
import { loadDaySummaries } from "./days";
import { db, loadSettings } from "./db";

/** Liefert das ZIP; geändert wird nichts. */
export async function exportCsv({ database = db, now = Date.now(), zone = deviceZone() } = {}): Promise<Uint8Array<ArrayBuffer>> {
  const today = logicalDayOf(now, zone);
  const inputs = await database.transaction("r", database.tables, async () => {
    const startDate = (await loadSettings(database))?.startDate;
    return {
      days: startDate ? await loadDaySummaries(startDate, today, today, { database }) : [],
      intake: await database.intake.toArray(),
      activities: await database.activities.toArray(),
      activityTypes: await database.activityTypes.toArray(),
      weights: await database.weights.toArray(),
    };
  });
  return zipFiles(csvFiles(inputs, zone), new Date(now));
}
