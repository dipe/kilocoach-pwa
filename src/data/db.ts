// IndexedDB über Dexie. Tabellen und Indizes entsprechen den Room-Tabellen des Originals;
// Einstellungen liegen als Einzeldatensatz (key "app") in der Tabelle kv.

import Dexie, { type EntityTable } from "dexie";
import type {
  ActivityEntry, ActivityType, AppSettings, DayRecord, Dish, DrinkType, IntakeEntry, Profile, SettingsPeriod, WeightMeasurement,
} from "../domain/model";

export interface KvRow { key: string; value: unknown }

/** Sicherheits-Backup vor einem Import (D-11); der Name enthält den UTC-Zeitpunkt und sortiert chronologisch. */
export interface SafetyBackup { name: string; json: string }

export class KilocoachDb extends Dexie {
  profile!: EntityTable<Profile, "id">;
  weights!: EntityTable<WeightMeasurement, "id">;
  intake!: EntityTable<IntakeEntry, "id">;
  dishes!: EntityTable<Dish, "id">;
  drinkTypes!: EntityTable<DrinkType, "id">;
  activityTypes!: EntityTable<ActivityType, "id">;
  activities!: EntityTable<ActivityEntry, "id">;
  dayRecords!: EntityTable<DayRecord, "id">;
  settingsPeriods!: EntityTable<SettingsPeriod, "id">;
  kv!: EntityTable<KvRow, "key">;
  safetyBackups!: EntityTable<SafetyBackup, "name">;

  constructor(name = "kilocoach") {
    super(name);
    this.version(1).stores({
      profile: "id",
      weights: "id, logicalDate",
      intake: "id, logicalDate, dishId",
      dishes: "id, lastUsedAt",
      drinkTypes: "id",
      activityTypes: "id",
      activities: "id, logicalDate, externalId",
      dayRecords: "id, &logicalDate",
      settingsPeriods: "id, &validFrom",
      kv: "key",
    });
    this.version(2).stores({ safetyBackups: "name" });
  }
}

export const db = new KilocoachDb();

export async function loadSettings(database: KilocoachDb = db): Promise<AppSettings | undefined> {
  return (await database.kv.get("app"))?.value as AppSettings | undefined;
}

export async function saveSettings(s: AppSettings, database: KilocoachDb = db): Promise<void> {
  await database.kv.put({ key: "app", value: s });
}

/** Bittet den Browser, die Daten nicht bei Speicherknappheit zu löschen. Chrome gewährt das installierten Apps meist still. */
export async function requestPersistentStorage(): Promise<boolean> {
  if (!navigator.storage?.persist) return false;
  return (await navigator.storage.persisted()) || navigator.storage.persist();
}
