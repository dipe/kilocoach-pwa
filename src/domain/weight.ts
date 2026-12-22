// Gewichtstrend (EWMA, zeitabhängig) [G2], Wochenveränderung [G3], Eingabeprüfung und Erinnerungsregel [G1],
// portiert aus core-domain/weight. Es wird nirgends gerundet außer bei der Eingabe (0,1 kg).

import type { WeightMeasurement } from "./model";
import { type LogicalDate, daysBetween, minusDays } from "./time";

export const ALPHA_DAY = 0.1;
export const WEIGHT_MIN_KG = 30;
export const WEIGHT_MAX_KG = 300;
export const REMINDER_DUE_AFTER_DAYS = 2;

export interface TrendPoint { date: LogicalDate; trendKg: number }

type M = Pick<WeightMeasurement, "logicalDate" | "timestamp" | "kg">;

/** Ein Trendpunkt je gemessenem Tag, aufsteigend; Messungen eines Tages werden gemittelt. */
export function trendSeries(measurements: readonly M[]): TrendPoint[] {
  for (const m of measurements) {
    if (!Number.isFinite(m.kg) || m.kg <= 0) throw new RangeError("kg muss endlich und > 0 sein");
  }
  const byDay = new Map<LogicalDate, number[]>();
  for (const m of [...measurements].sort((a, b) => cmp(a.logicalDate, b.logicalDate) || cmp(a.timestamp, b.timestamp))) {
    const list = byDay.get(m.logicalDate) ?? [];
    list.push(m.kg);
    byDay.set(m.logicalDate, list);
  }
  const points: TrendPoint[] = [];
  for (const [date, kgs] of byDay) {
    const mean = kgs.reduce((a, b) => a + b, 0) / kgs.length;
    const prev = points.at(-1);
    if (!prev) {
      points.push({ date, trendKg: mean });
    } else {
      const alpha = 1 - (1 - ALPHA_DAY) ** daysBetween(prev.date, date);
      points.push({ date, trendKg: prev.trendKg + alpha * (mean - prev.trendKg) });
    }
  }
  return points;
}

/** Trendgewicht am Tag: letzter Punkt ≤ date, davor der erste Punkt, ohne Punkte null. */
export function trendAt(date: LogicalDate, series: readonly TrendPoint[]): number | null {
  if (series.length === 0) return null;
  let found = series[0]!;
  for (const p of series) {
    if (p.date <= date) found = p;
    else break;
  }
  return found.trendKg;
}

/** (Trend heute − Trend vor 14 Tagen) / 2; null, wenn die erste Messung nach heute − 14 liegt. */
export function weeklyChangeKg(today: LogicalDate, measurements: readonly M[]): number | null {
  if (measurements.length === 0) return null;
  const start = minusDays(today, 14);
  const first = measurements.reduce((a, m) => (m.logicalDate < a ? m.logicalDate : a), measurements[0]!.logicalDate);
  if (first > start) return null;
  const s = trendSeries(measurements);
  return (trendAt(today, s)! - trendAt(start, s)!) / 2;
}

/** Rundet auf 0,1 kg (HALF_UP). */
export function roundKg(kg: number): number {
  return Math.sign(kg) * Math.round(Math.abs(kg) * 10 + 1e-9) / 10;
}

export type WeightError = "KG_INVALID" | "KG_OUT_OF_RANGE" | "DATE_BEFORE_START" | "DATE_IN_FUTURE";

export function kgError(kg: number | null | undefined): WeightError | null {
  if (kg == null || !Number.isFinite(kg)) return "KG_INVALID";
  const r = roundKg(kg);
  return r < WEIGHT_MIN_KG || r > WEIGHT_MAX_KG ? "KG_OUT_OF_RANGE" : null;
}

export function weightDateError(date: LogicalDate, startDate: LogicalDate | null, today: LogicalDate): WeightError | null {
  if (startDate != null && date < startDate) return "DATE_BEFORE_START";
  if (date > today) return "DATE_IN_FUTURE";
  return null;
}

/** Tage seit der letzten Messung, wenn der Hinweis fällig ist (≥ 2), sonst null. */
export function weightReminderDueDays(last: LogicalDate | null, today: LogicalDate, profileCreated: LogicalDate): number | null {
  const days = daysBetween(last ?? profileCreated, today);
  return days >= REMINDER_DUE_AFTER_DAYS ? days : null;
}

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
