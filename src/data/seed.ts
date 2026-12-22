import { ACTIVITY_TYPE_SEEDS, DRINK_TYPE_SEEDS } from "../domain/seeds";
import { type KilocoachDb, db } from "./db";

/** Legt Start-Aktivitätstypen und -Getränke an, aber nur in leeren Tabellen. */
export async function seedIfEmpty(database: KilocoachDb = db): Promise<void> {
  await database.transaction("rw", database.activityTypes, database.drinkTypes, async () => {
    if ((await database.activityTypes.count()) === 0) await database.activityTypes.bulkAdd(ACTIVITY_TYPE_SEEDS);
    if ((await database.drinkTypes.count()) === 0) await database.drinkTypes.bulkAdd(DRINK_TYPE_SEEDS);
  });
}
