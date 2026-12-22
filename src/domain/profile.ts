// Profil [P1]/[P2], D-72: Grenzen, Prüfung, Formularauswertung und Anzeigewerte,
// portiert aus core-domain/profile und feature-profile/ProfileForm.

import { type DeficitMax, type Sex, age, bmi, bmr } from "./energy";
import { parseDecimalDe } from "./format";
import type { Profile, WeightMeasurement } from "./model";
import { type LogicalDate, yearOf } from "./time";
import { WEIGHT_MAX_KG, WEIGHT_MIN_KG, trendAt, trendSeries } from "./weight";

export const ProfileLimits = {
  HEIGHT_MIN_CM: 120,
  HEIGHT_MAX_CM: 230,
  AGE_MIN: 14,
  AGE_MAX: 100,
  DEFAULT_TARGET_DEFICIT_KCAL: 300,
} as const;
const L = ProfileLimits;

export const birthYearRange = (todayYear: number) => ({ min: todayYear - L.AGE_MAX, max: todayYear - L.AGE_MIN });

export interface ProfileData { heightCm: number; birthYear: number; sex: Sex }
export interface ProfileInput extends ProfileData { weightKg: number }
export type ProfileField = keyof ProfileInput;
export type ProfileError = "REQUIRED" | "INVALID" | "OUT_OF_RANGE";
export type ProfileErrors = Partial<Record<ProfileField, ProfileError>>;

/** Prüft die Angaben; das Ergebnis enthält nur Felder mit Fehler. null heißt „fehlt“, NaN „nicht lesbar“. */
export function validateProfile(v: { [K in ProfileField]: ProfileInput[K] | null }, today: LogicalDate): ProfileErrors {
  const errors: ProfileErrors = {};
  const check = (field: "heightCm" | "birthYear" | "weightKg", min: number, max: number, whole: boolean) => {
    const x = v[field];
    if (x === null) errors[field] = "REQUIRED";
    else if (!Number.isFinite(x) || (whole && !Number.isInteger(x))) errors[field] = "INVALID";
    else if (x < min || x > max) errors[field] = "OUT_OF_RANGE";
  };
  const years = birthYearRange(yearOf(today));
  check("heightCm", L.HEIGHT_MIN_CM, L.HEIGHT_MAX_CM, true);
  check("birthYear", years.min, years.max, true);
  check("weightKg", WEIGHT_MIN_KG, WEIGHT_MAX_KG, false);
  if (v.sex === null) errors.sex = "REQUIRED";
  return errors;
}

/** Wie [validateProfile], aber ohne Gewicht (Profil bearbeiten, D-79). */
export function validateProfileData(v: { [K in keyof ProfileData]: ProfileData[K] | null }, today: LogicalDate): ProfileErrors {
  const { weightKg: _, ...errors } = validateProfile({ ...v, weightKg: null }, today);
  return errors;
}

/** Zieldefizit der ersten Periode: 0 bei gesperrtem Regler [E6], sonst höchstens 300. */
export const initialDeficit = (max: DeficitMax): number => (max.locked ? 0 : Math.min(L.DEFAULT_TARGET_DEFICIT_KCAL, max.valueKcal));

// ---- Formular ----

export interface ProfileForm { heightCm: string; birthYear: string; sex: Sex | null; weightKg: string }
export const EMPTY_PROFILE_FORM: ProfileForm = { heightCm: "", birthYear: "", sex: null, weightKg: "" };

/** Liest die Texte und prüft sie; `input` ist nur bei gültigem Formular gesetzt. */
export function evaluateProfileForm(form: ProfileForm, today: LogicalDate): { errors: ProfileErrors; input: ProfileInput | null } {
  const v = { ...evaluateData(form), weightKg: readNumber(form.weightKg) };
  const errors = validateProfile(v, today);
  return { errors, input: Object.keys(errors).length === 0 ? (v as ProfileInput) : null };
}

/** Wie [evaluateProfileForm] ohne Gewichtsfeld. */
export function evaluateProfileDataForm(form: ProfileForm, today: LogicalDate): { errors: ProfileErrors; input: ProfileData | null } {
  const v = evaluateData(form);
  const errors = validateProfileData(v, today);
  return { errors, input: Object.keys(errors).length === 0 ? (v as ProfileData) : null };
}

const readNumber = (text: string): number | null => (text.trim() === "" ? null : parseDecimalDe(text) ?? NaN);
const evaluateData = (form: ProfileForm) => ({ heightCm: readNumber(form.heightCm), birthYear: readNumber(form.birthYear), sex: form.sex });

// ---- Anzeigewerte ----

export interface ProfileOverview {
  age: number;
  /** Aus dem Trendgewicht von heute [E1], ganzzahlig. */
  bmrKcal: number;
  /** Letzte Messung. */
  currentKg: number;
  currentBmi: number;
  trendKg: number;
  /** Messung des Starttags, falls es sie gibt. */
  start: { kg: number; date: LogicalDate } | null;
}

/** null ohne Messungen. */
export function profileOverview(
  profile: Profile, measurements: readonly WeightMeasurement[], startDate: LogicalDate | null, today: LogicalDate,
): ProfileOverview | null {
  const latest = (ms: readonly WeightMeasurement[]) =>
    ms.reduce<WeightMeasurement | null>((a, m) => (a && Date.parse(a.timestamp) >= Date.parse(m.timestamp) ? a : m), null);
  const current = latest(measurements);
  const trendKg = trendAt(today, trendSeries(measurements));
  if (!current || trendKg === null) return null;
  const years = age(profile.birthYear, today);
  const start = startDate && latest(measurements.filter((m) => m.logicalDate === startDate));
  return {
    age: years,
    bmrKcal: Math.round(bmr(profile.sex, trendKg, profile.heightCm, years)),
    currentKg: current.kg,
    currentBmi: bmi(current.kg, profile.heightCm),
    trendKg,
    start: start ? { kg: start.kg, date: start.logicalDate } : null,
  };
}
