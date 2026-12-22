// „Zusammenführen“ (D-11, D-42) und „Ersetzen“ als reine Logik, portiert aus core-data/backup/MergeEngine.
// Beide Snapshots müssen in der einheitlichen Form aus backupFormat (canonical) vorliegen.

import type { AppSettings, Iso, Profile } from "../domain/model";
import type { BackupSnapshot, BackupWarning } from "./backupFormat";

export type BackupDataType = keyof BackupSnapshot;
export interface TypeResult { added: number; updated: number; unchanged: number }

/** Was ein Import schreiben muss: nur neue oder geänderte Datensätze. */
export interface MergeOutcome { write: BackupSnapshot; perType: Record<BackupDataType, TypeResult>; warnings: BackupWarning[] }

const result = (added: number, updated: number, unchanged: number): TypeResult => ({ added, updated, unchanged });
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const isNewer = (imported: Iso, local: Iso) => Date.parse(imported) > Date.parse(local);

/**
 * `dishId`/`drinkTypeId` ohne Ziel werden null (Warnung), eine Aktivität ohne Typ bleibt stehen (nur Warnung).
 * Ziele dürfen auch in [local] liegen (beim Zusammenführen).
 */
export function fixOrphans(s: BackupSnapshot, local?: BackupSnapshot): { snapshot: BackupSnapshot; warnings: BackupWarning[] } {
  const ids = (key: "dishes" | "drinkTypes" | "activityTypes") => new Set([...s[key], ...(local?.[key] ?? [])].map((r) => r.id));
  const dishIds = ids("dishes");
  const drinkIds = ids("drinkTypes");
  const typeIds = ids("activityTypes");
  const warnings: BackupWarning[] = [];
  const intake = s.intake.map((e) => {
    const fixed = { ...e };
    if (e.dishId != null && !dishIds.has(e.dishId)) {
      warnings.push({ code: "ORPHAN_DISH_ID", detail: e.id });
      fixed.dishId = null;
    }
    if (e.drinkTypeId != null && !drinkIds.has(e.drinkTypeId)) {
      warnings.push({ code: "ORPHAN_DRINK_TYPE_ID", detail: e.id });
      fixed.drinkTypeId = null;
    }
    return fixed;
  });
  for (const a of s.activities) if (!typeIds.has(a.typeId)) warnings.push({ code: "ORPHAN_ACTIVITY_TYPE_ID", detail: a.id });
  return { snapshot: { ...s, intake }, warnings };
}

export function replaceAll(imported: BackupSnapshot): MergeOutcome {
  const { snapshot: s, warnings } = fixOrphans(imported);
  return {
    write: s,
    warnings,
    perType: {
      profile: result(s.profile ? 1 : 0, 0, 0),
      weights: result(s.weights.length, 0, 0),
      intake: result(s.intake.length, 0, 0),
      dishes: result(s.dishes.length, 0, 0),
      drinkTypes: result(s.drinkTypes.length, 0, 0),
      activityTypes: result(s.activityTypes.length, 0, 0),
      activities: result(s.activities.length, 0, 0),
      dayRecords: result(s.dayRecords.length, 0, 0),
      settings: result(0, s.settings ? 1 : 0, 0),
      settingsPeriods: result(s.settingsPeriods.length, 0, 0),
    },
  };
}

/** Neueres `updatedAt` gewinnt (Vergleich in Millisekunden), Gleichstand gewinnt lokal. */
export function mergeAll(local: BackupSnapshot, imported: BackupSnapshot): MergeOutcome {
  const dishes = matchByName(local.dishes, imported.dishes);
  const drinks = matchByName(local.drinkTypes, imported.drinkTypes);
  const types = matchByName(local.activityTypes, imported.activityTypes);
  const { snapshot: r, warnings } = fixOrphans({
    ...imported,
    dishes: dishes.list,
    drinkTypes: drinks.list,
    activityTypes: types.list,
    intake: imported.intake.map((e) => ({
      ...e,
      dishId: e.dishId == null ? null : dishes.ids.get(e.dishId) ?? e.dishId,
      drinkTypeId: e.drinkTypeId == null ? null : drinks.ids.get(e.drinkTypeId) ?? e.drinkTypeId,
    })),
    activities: imported.activities.map((a) => ({ ...a, typeId: types.ids.get(a.typeId) ?? a.typeId })),
  }, local);

  const id = (x: { id: string }) => x.id;
  const m = {
    profile: mergeProfile(local.profile, r.profile),
    weights: mergeKeyed(local.weights, r.weights, id),
    intake: mergeKeyed(local.intake, r.intake, id),
    dishes: mergeKeyed(local.dishes, r.dishes, id),
    drinkTypes: mergeKeyed(local.drinkTypes, r.drinkTypes, id),
    activityTypes: mergeKeyed(local.activityTypes, r.activityTypes, id),
    activities: mergeKeyed(local.activities, r.activities, id),
    dayRecords: mergeKeyed(local.dayRecords, r.dayRecords, (x) => x.logicalDate),
    settings: mergeSettings(local.settings, r.settings),
    settingsPeriods: mergeKeyed(local.settingsPeriods, r.settingsPeriods, (x) => x.validFrom),
  };
  return {
    warnings,
    write: {
      profile: m.profile.write, weights: m.weights.write, intake: m.intake.write, dishes: m.dishes.write, drinkTypes: m.drinkTypes.write,
      activityTypes: m.activityTypes.write, activities: m.activities.write, dayRecords: m.dayRecords.write, settings: m.settings.write,
      settingsPeriods: m.settingsPeriods.write,
    },
    perType: Object.fromEntries(Object.entries(m).map(([k, v]) => [k, v.result])) as Record<BackupDataType, TypeResult>,
  };
}

/** Importe ohne id-Treffer, aber mit gleichem Namen (ohne Rand und Groß-/Kleinschreibung) erhalten die lokale id. */
function matchByName<T extends { id: string; name: string }>(local: T[], imported: T[]): { list: T[]; ids: Map<string, string> } {
  const normalized = (name: string) => name.trim().toLowerCase();
  const localIds = new Set(local.map((x) => x.id));
  const byName = new Map<string, string>();
  for (const x of [...local].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (!byName.has(normalized(x.name))) byName.set(normalized(x.name), x.id);
  }
  const ids = new Map<string, string>();
  const list = imported.map((x) => {
    const target = localIds.has(x.id) ? x.id : byName.get(normalized(x.name)) ?? x.id;
    ids.set(x.id, target);
    return target === x.id ? x : { ...x, id: target };
  });
  return { list, ids };
}

function mergeKeyed<T extends { updatedAt: Iso }>(local: T[], imported: T[], key: (x: T) => string): { write: T[]; result: TypeResult } {
  const work = new Map(local.map((x) => [key(x), x]));
  const written = new Map<string, T>();
  const added = new Set<string>();
  const updated = new Set<string>();
  for (const item of imported) {
    const k = key(item);
    const current = work.get(k);
    if (current && !(isNewer(item.updatedAt, current.updatedAt) && !same(item, current))) continue;
    if (!current) added.add(k);
    else if (!added.has(k)) updated.add(k);
    work.set(k, item);
    written.set(k, item);
  }
  return { write: [...written.values()], result: result(added.size, updated.size, imported.length - added.size - updated.size) };
}

function mergeProfile(local: Profile | null, imported: Profile | null): { write: Profile | null; result: TypeResult } {
  if (!imported) return { write: null, result: result(0, 0, 0) };
  if (!local) return { write: imported, result: result(1, 0, 0) };
  if (isNewer(imported.updatedAt, local.updatedAt) && !same(imported, local)) return { write: imported, result: result(0, 1, 0) };
  return { write: null, result: result(0, 0, 1) };
}

/** `startDate` ist immer das frühere beider Werte (D-25, D-42). */
function mergeSettings(local: AppSettings | null, imported: AppSettings | null): { write: AppSettings | null; result: TypeResult } {
  if (!imported) return { write: null, result: result(0, 0, 0) };
  if (!local) return { write: imported, result: result(0, 1, 0) };
  const winner = isNewer(imported.updatedAt, local.updatedAt) ? imported : local;
  const starts = [local.startDate, imported.startDate].filter((d) => d !== null).sort();
  const merged = { ...winner, startDate: starts[0] ?? null };
  return same(merged, local) ? { write: null, result: result(0, 0, 1) } : { write: merged, result: result(0, 1, 0) };
}
