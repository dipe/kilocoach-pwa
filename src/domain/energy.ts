// Energieformeln [E1]–[E8], Basisfaktor (D-55), Defizitgrenzen [E6] und Aktivitäts-kcal [E4],
// portiert aus core-domain/energy. Rundung wie Kotlin roundToInt: Math.round (x,5 Richtung +∞).

import { type LogicalDate, yearOf } from "./time";

export type Sex = "MALE" | "FEMALE";

export const EnergyConstants = {
  MIFFLIN_WEIGHT_FACTOR: 10,
  MIFFLIN_HEIGHT_FACTOR: 6.25,
  MIFFLIN_AGE_FACTOR: 5,
  MIFFLIN_MALE_CONSTANT: 5,
  MIFFLIN_FEMALE_CONSTANT: -161,
  MIN_INTAKE_OFFSET_KCAL: 200,
  KCAL_PER_KG: 7700,
  SIX_MONTH_DAYS: 182,
  BMI_TARGET_MIN: 18.5,
  BMI_TARGET_MAX: 24.9,
  DEFICIT_MIN: 100,
  DEFICIT_MAX: 500,
  DEFICIT_STEP: 25,
  DEFICIT_HISTORY_DAYS: 14,
  BASE_FACTOR_MIN: 1.0,
  BASE_FACTOR_MAX: 1.6,
  BASE_FACTOR_STEP: 0.05,
  DEFAULT_BASE_FACTOR: 1.2,
} as const;

const C = EnergyConstants;

function require(cond: boolean, msg: string): asserts cond {
  if (!cond) throw new RangeError(msg);
}

/** Grundumsatz nach Mifflin-St Jeor, ungerundet, [E1]. */
export function bmr(sex: Sex, kg: number, heightCm: number, age: number): number {
  require(kg > 0, "kg muss > 0 sein");
  require(heightCm > 0, "heightCm muss > 0 sein");
  require(age >= 0, "age muss >= 0 sein");
  const constant = sex === "MALE" ? C.MIFFLIN_MALE_CONSTANT : C.MIFFLIN_FEMALE_CONSTANT;
  return C.MIFFLIN_WEIGHT_FACTOR * kg + C.MIFFLIN_HEIGHT_FACTOR * heightCm - C.MIFFLIN_AGE_FACTOR * age + constant;
}

/** Alter = Jahr des logischen Tages − Geburtsjahr, [E1]. */
export const age = (birthYear: number, date: LogicalDate): number => yearOf(date) - birthYear;

/** BMI, ungerundet, [E2]. */
export function bmi(kg: number, heightCm: number): number {
  require(kg > 0, "kg muss > 0 sein");
  require(heightCm > 0, "heightCm muss > 0 sein");
  const m = heightCm / 100;
  return kg / (m * m);
}

/** TDEE = BMR × Basisfaktor + Aktivitäts-kcal, einmal gerundet, [E3]/D-15. */
export const tdee = (bmrKcal: number, baseFactor: number, activityKcal: number): number =>
  Math.round(bmrKcal * baseFactor + activityKcal);

/** Mindestzufuhr = BMR − 200, gerundet, [E5]. */
export const minIntake = (bmrKcal: number): number => Math.round(bmrKcal - C.MIN_INTAKE_OFFSET_KCAL);

/** Erwarteter Verlust in 6 Monaten in kg, [E7]. */
export function sixMonthLossKg(deficit: number): number {
  require(deficit >= 0, "deficit muss >= 0 sein");
  return (deficit * C.SIX_MONTH_DAYS) / C.KCAL_PER_KG;
}

/** Zielgewicht-Spanne für BMI 18,5–24,9, auf 0,1 kg nach innen gerundet, [E8]/D-35. */
export function targetWeightRange(heightCm: number): { min: number; max: number } {
  require(heightCm > 0, "heightCm muss > 0 sein");
  const sq = (heightCm / 100) ** 2;
  return {
    min: Math.ceil(C.BMI_TARGET_MIN * sq * 10 - 1e-9) / 10,
    max: Math.floor(C.BMI_TARGET_MAX * sq * 10 + 1e-9) / 10,
  };
}

/** Raster des Basisfaktors 1,00–1,60 in 0,05-Schritten, D-55. */
export const BaseFactor = {
  maxIndex: Math.round((C.BASE_FACTOR_MAX - C.BASE_FACTOR_MIN) / C.BASE_FACTOR_STEP),
  at(i: number): number {
    return (100 + i * 5) / 100;
  },
  snap(x: number): number {
    const i = Math.round((x - C.BASE_FACTOR_MIN) / C.BASE_FACTOR_STEP);
    return this.at(Math.min(Math.max(i, 0), this.maxIndex));
  },
  values(): number[] {
    return Array.from({ length: this.maxIndex + 1 }, (_, i) => this.at(i));
  },
  isValid(x: number): boolean {
    return x >= C.BASE_FACTOR_MIN - 1e-9 && x <= C.BASE_FACTOR_MAX + 1e-9 && Math.abs(x - this.snap(x)) <= 1e-9;
  },
};

export interface DeficitMax { valueKcal: number; locked: boolean }

/** Obergrenze des Defizit-Reglers, [E6]/D-26/D-64. */
export function maxDeficit(avgTdee: number | null, bmrKcal: number, baseFactor: number): DeficitMax {
  const base = avgTdee ?? bmrKcal * baseFactor;
  const diff = base - minIntake(bmrKcal);
  const floored = Math.floor(diff / C.DEFICIT_STEP) * C.DEFICIT_STEP;
  const value = Math.max(0, Math.min(C.DEFICIT_MAX, floored));
  return { valueKcal: value, locked: value < C.DEFICIT_MIN };
}

/** Wählbare Defizit-Stufen 100..max in 25er-Schritten. */
export function deficitSteps(max: number): number[] {
  const out: number[] = [];
  for (let v = C.DEFICIT_MIN; v <= max; v += C.DEFICIT_STEP) out.push(v);
  return out;
}

/** Netto-kcal einer Aktivität: (MET − 1) × BMR/24 × Dauer(h), ungerundet, [E4]/D-54. */
export function activityNetKcal(met: number, bmrKcal: number, durationMin: number): number {
  require(met >= 1, "met muss >= 1.0 sein");
  require(durationMin >= 0, "durationMin muss >= 0 sein");
  return ((met - 1) * bmrKcal) / 24 * durationMin / 60;
}
