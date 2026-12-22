// Regeln für Einstellungswerte: Schritte-Sockel (D-96) und Uhrzeit der Abend-Erinnerung (D-79).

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
