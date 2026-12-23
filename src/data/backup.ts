// JSON-Sicherung im Format des Android-Originals (Schema 1): Export, Vorschau und Import (Ersetzen/Zusammenführen).
// Vor jedem Import entsteht ein Sicherheits-Backup in der Tabelle safetyBackups, die neuesten fünf bleiben (D-11).

import { type AppSettings, type Iso, DEFAULT_SETTINGS } from "../domain/model";
import { type LogicalDate, daysBetween } from "../domain/time";
import {
  type BackupError, type BackupMigrator, type BackupSnapshot, type BackupWarning, canonical, encodeBackup, validateBackup,
} from "./backupFormat";
import { type BackupDataType, type TypeResult, mergeAll, replaceAll } from "./backupMerge";
import { type KilocoachDb, db, loadSettings, saveSettings } from "./db";
import { seedIfEmpty } from "./seed";

export type { BackupDataType, BackupError, BackupWarning, TypeResult };
export type ImportMode = "REPLACE" | "MERGE";
export const SAFETY_BACKUPS_KEPT = 5;

export interface ImportPreview {
  schemaVersion: number;
  exportedAt: Iso | null;
  counts: Record<BackupDataType, number>;
  /** Zeitraum über Gewichte, Mahlzeiten, Aktivitäten und Tagesabschlüsse. */
  dateFrom: LogicalDate | null;
  dateTo: LogicalDate | null;
  warnings: BackupWarning[];
  errors: BackupError[];
  needsMigration: boolean;
}

export interface ImportResult { perType: Record<BackupDataType, TypeResult>; warnings: BackupWarning[]; safetyBackupName: string }

/** Die Datei ist ungültig; es wurde nichts geändert und kein Sicherheits-Backup angelegt. */
export class BackupImportError extends Error {
  constructor(readonly errors: BackupError[]) {
    super(`Sicherung nicht importierbar: ${errors.map((e) => (e.detail ? `${e.code} (${e.detail})` : e.code)).join(", ")}`);
    this.name = "BackupImportError";
  }
}

const fileName = (ms: number) => `kilocoach-backup-${new Date(ms).toISOString().replace(/[-:.Z]/g, "").replace("T", "-")}.json`;

export async function exportJson(database: KilocoachDb = db, now = Date.now()): Promise<string> {
  return database.transaction("r", database.tables, async () => encodeBackup(await readLocal(database), now));
}

/** Prüft die Datei und fasst ihren Inhalt zusammen, ohne etwas zu ändern. Wirft bei ungültigen Dateien nicht. */
export function previewBackup(text: string, migrators: readonly BackupMigrator[] = []): ImportPreview {
  const v = validateBackup(text, migrators);
  const s = v.snapshot;
  const dates = s ? [...s.weights, ...s.intake, ...s.activities, ...s.dayRecords].map((r) => r.logicalDate).sort() : [];
  return {
    schemaVersion: v.schemaVersion,
    exportedAt: v.exportedAt,
    counts: {
      profile: s?.profile ? 1 : 0,
      weights: s?.weights.length ?? 0,
      intake: s?.intake.length ?? 0,
      dishes: s?.dishes.length ?? 0,
      drinkTypes: s?.drinkTypes.length ?? 0,
      activityTypes: s?.activityTypes.length ?? 0,
      activities: s?.activities.length ?? 0,
      dayRecords: s?.dayRecords.length ?? 0,
      settings: s?.settings ? 1 : 0,
      settingsPeriods: s?.settingsPeriods.length ?? 0,
    },
    dateFrom: dates[0] ?? null,
    dateTo: dates.at(-1) ?? null,
    warnings: v.warnings,
    errors: v.errors,
    needsMigration: v.needsMigration,
  };
}

export interface ImportOptions { database?: KilocoachDb; now?: number; migrators?: readonly BackupMigrator[] }

/**
 * Importiert eine Sicherung. Sicherheits-Backup und alle Änderungen laufen in einer Transaktion: Entweder ist
 * danach alles übernommen, oder der alte Stand bleibt vollständig. Ungültige Dateien ergeben [BackupImportError].
 */
export async function importBackup(text: string, mode: ImportMode, options: ImportOptions = {}): Promise<ImportResult> {
  const { database = db, now = Date.now(), migrators = [] } = options;
  const { snapshot, errors } = validateBackup(text, migrators);
  if (errors.length > 0 || !snapshot) throw new BackupImportError(errors);
  return database.transaction("rw", database.tables, async () => {
    const local = await readLocal(database);
    const safetyBackupName = fileName(now);
    await database.safetyBackups.put({ name: safetyBackupName, json: encodeBackup(local, now) });
    const names = await database.safetyBackups.toCollection().primaryKeys();
    await database.safetyBackups.bulkDelete(names.slice(0, -SAFETY_BACKUPS_KEPT));

    const outcome = mode === "REPLACE" ? replaceAll(snapshot) : mergeAll(local, snapshot);
    if (mode === "REPLACE") await clearData(database);
    await write(database, outcome.write);
    return { perType: outcome.perType, warnings: outcome.warnings, safetyBackupName };
  });
}

/**
 * Löscht alles, was die App gespeichert hat, auch API-Keys, Modellliste und Sicherheits-Backups. Danach ist sie wie neu
 * installiert, mit den Start-Getränken und -Aktivitäten. Gelingt es nicht ganz, bleibt alles stehen.
 */
export async function deleteAllData(database: KilocoachDb = db): Promise<void> {
  await database.transaction("rw", database.tables, async () => {
    for (const table of database.tables) await table.clear();
    await seedIfEmpty(database);
  });
}

// ---- Erinnerung an die Sicherung ----

const LAST_EXPORT_KEY = "lastExportAt";
export const BACKUP_DUE_AFTER_DAYS = 14;

/** Zeitpunkt des letzten Exports in ms; gehört zum Gerät und steht deshalb nicht in der Sicherung. */
export const lastExportAt = async (database: KilocoachDb = db): Promise<number | undefined> =>
  (await database.kv.get(LAST_EXPORT_KEY))?.value as number | undefined;

export async function markExported(now: number, database: KilocoachDb = db): Promise<void> {
  await database.kv.put({ key: LAST_EXPORT_KEY, value: now });
}

/** Tage seit dem letzten Export (ersatzweise seit dem Anlegen des Profils), wenn eine Sicherung fällig ist, sonst null. */
export function backupDueDays(last: LogicalDate | null, today: LogicalDate, profileCreated: LogicalDate): number | null {
  const days = daysBetween(last ?? profileCreated, today);
  return days >= BACKUP_DUE_AFTER_DAYS ? days : null;
}

/** Liest alle Daten; aus kv nur die Einstellungen, damit der API-Key nie in eine Sicherung gerät (D-14). */
async function readLocal(d: KilocoachDb): Promise<BackupSnapshot & { settings: AppSettings }> {
  const profile = await d.profile.toCollection().first();
  return {
    profile: profile ? canonical.profile(profile) : null,
    weights: (await d.weights.toArray()).map(canonical.weight),
    intake: (await d.intake.toArray()).map(canonical.intake),
    dishes: (await d.dishes.toArray()).map(canonical.dish),
    drinkTypes: (await d.drinkTypes.toArray()).map(canonical.drinkType),
    activityTypes: (await d.activityTypes.toArray()).map(canonical.activityType),
    activities: (await d.activities.toArray()).map(canonical.activity),
    dayRecords: (await d.dayRecords.toArray()).map(canonical.dayRecord),
    settings: canonical.settings({ ...DEFAULT_SETTINGS, ...(await loadSettings(d)) }),
    settingsPeriods: (await d.settingsPeriods.toArray()).map(canonical.period),
  };
}

async function clearData(d: KilocoachDb): Promise<void> {
  const tables = [
    d.profile, d.weights, d.intake, d.dishes, d.drinkTypes, d.activityTypes, d.activities, d.dayRecords, d.settingsPeriods,
  ];
  for (const t of tables) await t.clear();
}

async function write(d: KilocoachDb, w: BackupSnapshot): Promise<void> {
  if (w.profile) {
    await d.profile.clear();
    await d.profile.put(w.profile);
  }
  await d.weights.bulkPut(w.weights);
  await d.intake.bulkPut(w.intake);
  await d.dishes.bulkPut(w.dishes);
  await d.drinkTypes.bulkPut(w.drinkTypes);
  await d.activityTypes.bulkPut(w.activityTypes);
  await d.activities.bulkPut(w.activities);
  // Datum bzw. validFrom sind eindeutig: Die neue Zeile ersetzt die alte samt id (wie REPLACE in Room).
  await d.dayRecords.where("logicalDate").anyOf(w.dayRecords.map((r) => r.logicalDate)).delete();
  await d.dayRecords.bulkPut(w.dayRecords);
  await d.settingsPeriods.where("validFrom").anyOf(w.settingsPeriods.map((p) => p.validFrom)).delete();
  await d.settingsPeriods.bulkPut(w.settingsPeriods);
  if (w.settings) await saveSettings(w.settings, d);
}
