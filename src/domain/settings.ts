// Regeln für Einstellungswerte: Obergrenze des Zieldefizits [E6], Schritte-Sockel (D-96) und Uhrzeit der Abend-Erinnerung (D-79).

import type { DaySummary } from "./balance";
import { type DeficitMax, EnergyConstants, maxDeficit } from "./energy";
import { type LogicalDate, minusDays } from "./time";

/**
 * Obergrenze des Zieldefizits aus dem mittleren Verbrauch der abgeschlossenen Tage der letzten 14 Tage (mit heute);
 * ohne solche Tage zählen Grundumsatz und Basisfaktor von heute. null ohne Tageswerte für heute.
 */
export function deficitLimit(days: readonly DaySummary[], today: LogicalDate): DeficitMax | null {
  const current = days.find((d) => d.date === today);
  if (!current) return null;
  const from = minusDays(today, EnergyConstants.DEFICIT_HISTORY_DAYS - 1);
  const closed = days.filter((d) => d.status === "CLOSED" && d.date >= from && d.date <= today);
  const average = closed.length > 0 ? closed.reduce((sum, d) => sum + d.tdee, 0) / closed.length : null;
  return maxDeficit(average, current.bmr, current.baseFactor);
}

export const STEP_BASELINE_MAX = 10_000;
export const STEP_BASELINE_STEP = 500;

/** Begrenzt auf 0..10000 und das 500er-Raster. */
export function snapStepBaseline(value: number): number {
  const clamped = Math.min(Math.max(value, 0), STEP_BASELINE_MAX);
  return Math.floor((clamped + STEP_BASELINE_STEP / 2) / STEP_BASELINE_STEP) * STEP_BASELINE_STEP;
}

export const DEFAULT_REMINDER_TIME = "22:00";
export const MIN_REMINDER_TIME = "12:00";

/** `HH:mm`; unlesbar ergibt 22:00, vor 12:00 wird auf 12:00 begrenzt, Sekunden entfallen. */
export function coerceReminderTime(text: string): string {
  const m = /^((?:[01]\d|2[0-3]):[0-5]\d)(?::[0-5]\d(?:\.\d{1,9})?)?$/.exec(text);
  if (!m) return DEFAULT_REMINDER_TIME;
  return m[1]! < MIN_REMINDER_TIME ? MIN_REMINDER_TIME : m[1]!;
}
