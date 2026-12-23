// Basisfaktor, Zieldefizit, Zielgewicht und Schritte-Sockel ändern, portiert aus UpdateSettingsPeriod, SettingsViewModel und TargetViewModel.

import { isManualSteps, stepsToMinutes } from "../domain/activity";
import { settingsAt } from "../domain/balance";
import { BaseFactor, EnergyConstants, targetWeightRange } from "../domain/energy";
import { PORTION_LARGE, PORTION_SMALL, PORTION_STEP, snapPortion } from "../domain/composition";
import { type AppSettings, DEFAULT_SETTINGS, type SettingsPeriod } from "../domain/model";
import { STEP_BASELINE_STEP, snapStepBaseline } from "../domain/settings";
import type { LogicalDate } from "../domain/time";
import { type KilocoachDb, db, loadSettings, saveSettings } from "./db";

interface Context { database?: KilocoachDb; now?: number }

/** Schreibt eine Periode ab heute; frühere Tage behalten ihre Werte (D-8). Mehrere Änderungen am selben Tag ändern dieselbe Periode (D-69). */
async function changePeriod(
  today: LogicalDate, change: (current: SettingsPeriod) => Partial<Pick<SettingsPeriod, "baseFactor" | "targetDeficitKcal">>,
  { database = db, now = Date.now() }: Context,
): Promise<void> {
  await database.transaction("rw", database.settingsPeriods, async () => {
    const current = settingsAt(today, await database.settingsPeriods.toArray());
    if (!current) throw new Error("Keine Einstellungsperiode vorhanden");
    const next = { ...current, ...change(current) };
    if (next.baseFactor === current.baseFactor && next.targetDeficitKcal === current.targetDeficitKcal) return;
    await database.settingsPeriods.put({
      ...next, id: current.validFrom === today ? current.id : crypto.randomUUID(), updatedAt: new Date(now).toISOString(), validFrom: today,
    });
  });
}

/** Ein Schritt im 0,05er-Raster von 1,00 bis 1,60; an den Grenzen passiert nichts. */
export const stepBaseFactor = (today: LogicalDate, direction: 1 | -1, context: Context = {}): Promise<void> =>
  changePeriod(today, (p) => ({ baseFactor: BaseFactor.snap(BaseFactor.snap(p.baseFactor) + direction * EnergyConstants.BASE_FACTOR_STEP) }), context);

export async function setTargetDeficit(today: LogicalDate, kcal: number, context: Context = {}): Promise<void> {
  const { DEFICIT_MIN, DEFICIT_MAX, DEFICIT_STEP } = EnergyConstants;
  if (!(kcal >= DEFICIT_MIN && kcal <= DEFICIT_MAX && kcal % DEFICIT_STEP === 0)) throw new RangeError("Ungültiges Zieldefizit");
  await changePeriod(today, () => ({ targetDeficitKcal: kcal }), context);
}

/** null löscht das Zielgewicht; Werte unter der Untergrenze zur Profilgröße (BMI 18,5) werden abgewiesen. */
export async function setTargetWeight(kg: number | null, { database = db, now = Date.now() }: Context = {}): Promise<void> {
  await database.transaction("rw", database.profile, database.kv, async () => {
    const profile = await database.profile.toCollection().first();
    if (!profile) throw new Error("Kein Profil vorhanden");
    if (kg !== null && !(kg >= targetWeightRange(profile.heightCm).min)) throw new RangeError("Zielgewicht zu niedrig");
    await updateSettings(database, now, () => ({ targetWeightKg: kg }));
  });
}

/**
 * Ein 500er-Schritt des Schritte-Sockels (0 bis 10.000). Wirkt ab heute: Von Hand eingetragene Schritte des Tages werden neu umgerechnet.
 * Liegen sie jetzt unter dem Sockel, bleibt der Eintrag mit 0 Minuten stehen, damit die Schrittzahl nicht verloren geht.
 */
export async function stepStepBaseline(today: LogicalDate, direction: 1 | -1, { database = db, now = Date.now() }: Context = {}): Promise<void> {
  await database.transaction("rw", database.kv, database.activities, async () => {
    const { stepBaseline } = await updateSettings(database, now, (s) => ({
      stepBaseline: snapStepBaseline(snapStepBaseline(s.stepBaseline) + direction * STEP_BASELINE_STEP),
    }));
    for (const e of (await database.activities.where("logicalDate").equals(today).toArray()).filter(isManualSteps)) {
      const durationMin = stepsToMinutes(e.steps!, stepBaseline);
      if (durationMin !== e.durationMin) await database.activities.put({ ...e, durationMin, updatedAt: new Date(now).toISOString() });
    }
  });
}

/** Ein 5-%-Schritt der kleinen (50 bis 95 %) oder großen Portion (105 bis 200 %, D-57). */
export async function stepPortion(size: "small" | "large", direction: 1 | -1, { database = db, now = Date.now() }: Context = {}): Promise<void> {
  const key = size === "small" ? "portionFactorSmall" : "portionFactorLarge";
  const { min, max } = size === "small" ? PORTION_SMALL : PORTION_LARGE;
  await database.transaction("rw", database.kv, () => updateSettings(database, now, (s) => ({
    [key]: Math.min(Math.max(snapPortion(snapPortion(s[key]) + direction * PORTION_STEP), min), max),
  })));
}

/** Ohne Änderung wird nicht geschrieben. */
async function updateSettings(database: KilocoachDb, now: number, change: (s: AppSettings) => Partial<AppSettings>): Promise<AppSettings> {
  const current = (await loadSettings(database)) ?? DEFAULT_SETTINGS;
  const changes = change(current);
  if ((Object.keys(changes) as (keyof AppSettings)[]).every((k) => changes[k] === current[k])) return current;
  const next = { ...current, ...changes, updatedAt: new Date(now).toISOString() };
  await saveSettings(next, database);
  return next;
}
