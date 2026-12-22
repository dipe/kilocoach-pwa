// Onboarding abschließen und Profil bearbeiten, portiert aus core-domain/profile (CompleteOnboarding, UpdateProfile).

import { EnergyConstants, age, bmr, maxDeficit } from "../domain/energy";
import { DEFAULT_SETTINGS } from "../domain/model";
import { type ProfileData, type ProfileInput, initialDeficit, validateProfile, validateProfileData } from "../domain/profile";
import { deviceZone, logicalDayOf } from "../domain/time";
import { type KilocoachDb, db, loadSettings, saveSettings } from "./db";

interface Context { database?: KilocoachDb; now?: number; zone?: string }

/**
 * Legt Startmessung, Starttag, erste Einstellungsperiode (Basisfaktor 1,2, Zieldefizit 300 bzw. weniger) und Profil an.
 * Alles in einer Transaktion; Messung und Periode des heutigen Tages werden ersetzt.
 */
export async function completeOnboarding(input: ProfileInput, { database = db, now = Date.now(), zone = deviceZone() }: Context = {}): Promise<void> {
  const today = logicalDayOf(now, zone);
  if (Object.keys(validateProfile(input, today)).length > 0) throw new RangeError("Ungültige Profilangaben");
  const updatedAt = new Date(now).toISOString();
  const baseFactor = EnergyConstants.DEFAULT_BASE_FACTOR;
  const bmrKcal = bmr(input.sex, input.weightKg, input.heightCm, age(input.birthYear, today));
  const tables = [database.profile, database.weights, database.settingsPeriods, database.kv];
  await database.transaction("rw", tables, async () => {
    const existing = await database.weights.where("logicalDate").equals(today).first();
    await database.weights.put({
      id: existing?.id ?? crypto.randomUUID(), updatedAt, logicalDate: today, timestamp: updatedAt, kg: input.weightKg,
    });
    await saveSettings({ ...DEFAULT_SETTINGS, ...(await loadSettings(database)), updatedAt, startDate: today }, database);
    await database.settingsPeriods.where("validFrom").equals(today).delete();
    await database.settingsPeriods.add({
      id: crypto.randomUUID(), updatedAt, validFrom: today, baseFactor,
      targetDeficitKcal: initialDeficit(maxDeficit(null, bmrKcal, baseFactor)),
    });
    await database.profile.clear();
    await database.profile.add({
      id: crypto.randomUUID(), updatedAt, heightCm: input.heightCm, birthYear: input.birthYear, sex: input.sex, createdDate: today,
    });
  });
}

/** Ändert Größe, Geburtsjahr und Geschlecht; ohne Änderung wird nicht geschrieben. Das Gewicht gibt es nur im Gewicht-Tab (D-79). */
export async function updateProfile(data: ProfileData, { database = db, now = Date.now(), zone = deviceZone() }: Context = {}): Promise<void> {
  if (Object.keys(validateProfileData(data, logicalDayOf(now, zone))).length > 0) throw new RangeError("Ungültige Profilangaben");
  await database.transaction("rw", database.profile, async () => {
    const p = await database.profile.toCollection().first();
    if (!p) throw new Error("Kein Profil vorhanden");
    if (p.heightCm === data.heightCm && p.birthYear === data.birthYear && p.sex === data.sex) return;
    await database.profile.put({
      ...p, heightCm: data.heightCm, birthYear: data.birthYear, sex: data.sex, updatedAt: new Date(now).toISOString(),
    });
  });
}
