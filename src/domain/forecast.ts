// Plan- und Ist-Prognose des Zielgewichts [G5]/D-21, portiert aus core-domain/forecast.

import type { DaySummary } from "./balance";
import { EnergyConstants } from "./energy";
import { type LogicalDate, minusDays, plusDays } from "./time";

export const FORECAST_WINDOW_DAYS = 28;
export const FORECAST_MIN_DAYS = 7;

export type PlanForecast = { kind: "REACHED" } | { kind: "ON_DATE"; date: LogicalDate; days: number };

export type ActualForecast =
  | { kind: "TOO_LITTLE_DATA" }
  | { kind: "NOT_REACHABLE" }
  | { kind: "REACHED" }
  | { kind: "RANGE"; mid: LogicalDate; earliest: LogicalDate; latest: LogicalDate | null };

const daysFor = (diffKg: number, deficitPerDay: number) =>
  Math.ceil((diffKg * EnergyConstants.KCAL_PER_KG) / deficitPerDay - 1e-9);

/** Planprognose aus dem Zieldefizit; null ohne positives Defizit. */
export function planForecast(trendKg: number, targetKg: number, targetDeficitKcal: number, today: LogicalDate): PlanForecast | null {
  if (targetDeficitKcal <= 0) return null;
  if (trendKg <= targetKg) return { kind: "REACHED" };
  const days = daysFor(trendKg - targetKg, targetDeficitKcal);
  return { kind: "ON_DATE", date: plusDays(today, days), days };
}

/** Ist-Prognose aus abgeschlossenen Tagen der letzten 28 Tage mit Bandbreite ± Standardfehler. */
export function actualForecast(summaries: readonly DaySummary[], trendKg: number, targetKg: number, today: LogicalDate): ActualForecast {
  if (trendKg <= targetKg) return { kind: "REACHED" };
  const from = minusDays(today, FORECAST_WINDOW_DAYS);
  const to = minusDays(today, 1);
  const seen = new Set<LogicalDate>();
  const balances: number[] = [];
  for (const s of summaries) {
    if (s.status === "CLOSED" && s.date >= from && s.date <= to && !seen.has(s.date)) {
      seen.add(s.date);
      balances.push(s.balance);
    }
  }
  const n = balances.length;
  if (n < FORECAST_MIN_DAYS) return { kind: "TOO_LITTLE_DATA" };
  const mean = balances.reduce((a, b) => a + b, 0) / n;
  if (mean >= 0) return { kind: "NOT_REACHABLE" };
  const sd = Math.sqrt(balances.reduce((s, b) => s + (b - mean) ** 2, 0) / (n - 1));
  const se = sd / Math.sqrt(n);
  const diff = trendKg - targetKg;
  const at = (rate: number) => plusDays(today, daysFor(diff, rate));
  return { kind: "RANGE", mid: at(-mean), earliest: at(-mean + se), latest: mean + se >= 0 ? null : at(-mean - se) };
}
