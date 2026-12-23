// Reine Logik des Gewichtsdiagramms: Zeiträume, schöne Achsenwerte und Datenreihen.
// Portiert aus core-ui/chart/ChartScale und feature-weight (ChartRange, WeightChart).

import { formatDate, formatOneDecimal } from "./format";
import type { WeightMeasurement } from "./model";
import { type LogicalDate, daysBetween, minusDays, minusMonths } from "./time";
import { type TrendPoint, trendAt, trendSeries } from "./weight";

const EPS = 1e-9;
const MAX_TICKS = 5;
/** Schmalere Wertebereiche werden auf 1 kg aufgeweitet, damit Schwankungen von 100 g nicht wie Sprünge aussehen. */
const MIN_SPAN_KG = 0.4;
/** Für das Zielgewicht darf die y-Achse höchstens so viel höher werden, sonst wäre der Verlauf nur noch ein flacher Strich. */
const MAX_TARGET_STRETCH = 2;

/** Kleinster Wert aus {1, 2, 5}·10^k, der mindestens [raw] ist. */
function niceStep(raw: number): number {
  const base = 10 ** Math.floor(Math.log10(raw));
  const m = raw / base;
  return (m <= 1 + EPS ? 1 : m <= 2 + EPS ? 2 : m <= 5 + EPS ? 5 : 10) * base;
}

/** Schöne Achsenwerte, aufsteigend; erster und letzter umfassen alle Daten. Gleiche Grenzen ergeben ±1 um den Wert. */
export function niceTicks(min: number, max: number, maxTicks: number): number[] {
  const lo = Math.min(min, max);
  const hi = Math.max(min, max);
  if (hi - lo < EPS) return [lo - 1, lo, lo + 1];
  const intervals = Math.max(maxTicks, 2) - 1;
  for (let step = niceStep((hi - lo) / intervals); ; step = niceStep(step * 1.5)) {
    const first = Math.floor(lo / step + EPS);
    const last = Math.ceil(hi / step - EPS);
    if (last - first <= intervals) {
      return Array.from({ length: last - first + 1 }, (_, i) => Math.round((first + i) * step * 1e9) / 1e9);
    }
  }
}

/** Bereich mit Breite > 0: gleiche Grenzen werden zu ±1. */
export const safeRange = (from: number, to: number): [number, number] => (Math.abs(to - from) < EPS ? [from - 1, to + 1] : [from, to]);

/** Bildet [value] aus [from]..[to] linear auf 0..[size] ab. */
export const mapTo = (value: number, from: number, to: number, size: number): number =>
  Math.abs(to - from) < EPS ? size / 2 : ((value - from) / (to - from)) * size;

export const CHART_RANGES = [
  { key: "1W", label: "1 W", name: "1 Woche" },
  { key: "2W", label: "2 W", name: "2 Wochen" },
  { key: "4W", label: "4 W", name: "4 Wochen" },
  { key: "3M", label: "3 M", name: "3 Monate" },
  { key: "ALL", label: "Alles", name: "Alles" },
] as const;
export type ChartRange = (typeof CHART_RANGES)[number]["key"];

/** Erster Tag des Zeitraums; „Alles“ beginnt mit der ersten Messung, ohne Messung heute. */
export function rangeStart(range: ChartRange, today: LogicalDate, first: LogicalDate | null): LogicalDate {
  switch (range) {
    case "1W": return minusDays(today, 7);
    case "2W": return minusDays(today, 14);
    case "4W": return minusDays(today, 28);
    case "3M": return minusMonths(today, 3);
    case "ALL": return first ?? today;
  }
}

/** Höchstens 5 gleichmäßig verteilte Tage, der letzte ist heute. */
export function dayTicks(from: LogicalDate, today: LogicalDate): LogicalDate[] {
  const span = daysBetween(from, today);
  const step = Math.max(1, Math.ceil(span / (MAX_TICKS - 1)));
  const ticks: LogicalDate[] = [];
  for (let back = 0; back <= span; back += step) ticks.unshift(minusDays(today, back));
  return ticks;
}

export interface WeightChart {
  start: LogicalDate;
  today: LogicalDate;
  /** Einzelmessungen im Zeitraum, zeitlich aufsteigend. */
  points: { date: LogicalDate; kg: number }[];
  /** Trend im Zeitraum; er beginnt am linken Rand, wenn es ältere Messungen gibt. */
  trend: TrendPoint[];
  yTicks: number[];
  xTicks: LogicalDate[];
  lastTrendKg: number;
  /** Zielgewicht: als Linie im Bild oder, wenn es zu weit weg ist, darunter bzw. darüber. */
  target: { kg: number; place: "INSIDE" | "BELOW" | "ABOVE" } | null;
}

/** Daten des Diagramms; null ohne Messung im Zeitraum. Der Trend rechnet immer über den ganzen Verlauf. */
export function weightChart(
  range: ChartRange, today: LogicalDate, measurements: readonly Pick<WeightMeasurement, "logicalDate" | "timestamp" | "kg">[],
  targetKg: number | null = null,
): WeightChart | null {
  const series = trendSeries(measurements);
  const start = rangeStart(range, today, series[0]?.date ?? null);
  const points = measurements
    .filter((m) => m.logicalDate >= start && m.logicalDate <= today)
    .sort((a, b) => (a.logicalDate + a.timestamp < b.logicalDate + b.timestamp ? -1 : 1))
    .map((m) => ({ date: m.logicalDate, kg: m.kg }));
  if (points.length === 0) return null;
  const trend = series.filter((p) => p.date >= start && p.date <= today);
  if (series[0]!.date < start && trend[0]!.date > start) trend.unshift({ date: start, trendKg: trendAt(start, series)! });
  const values = [...points.map((p) => p.kg), ...trend.map((p) => p.trendKg)];
  let lo = Math.min(...values);
  let hi = Math.max(...values);
  if (hi - lo < MIN_SPAN_KG) {
    const mid = (lo + hi) / 2;
    lo = mid - 0.5;
    hi = mid + 0.5;
  }
  if (targetKg !== null) {
    const [withLo, withHi] = [Math.min(lo, targetKg), Math.max(hi, targetKg)];
    if (withHi - withLo <= (hi - lo) * MAX_TARGET_STRETCH + EPS) [lo, hi] = [withLo, withHi];
  }
  const yTicks = niceTicks(lo, hi, MAX_TICKS);
  const place = targetKg === null ? null : targetKg < yTicks[0]! - EPS ? "BELOW" : targetKg > yTicks.at(-1)! + EPS ? "ABOVE" : "INSIDE";
  return {
    start, today, points, trend, yTicks, xTicks: dayTicks(start, today), lastTrendKg: trendAt(today, series)!,
    target: place && { kg: targetKg!, place },
  };
}

/** Achsenbeschriftung in kg: eine Nachkommastelle nur bei Schritten unter 1 kg. */
export const formatChartKg = (value: number, step: number): string => (step < 1 ? formatOneDecimal(value) : String(Math.round(value)));

/** Tag an der Achse: „03.12.“, über mehr als ein Jahr mit Jahreszahl „03.12.26“. */
export function formatChartDay(date: LogicalDate, spanDays: number): string {
  const full = formatDate(date);
  return spanDays > 365 ? full.slice(0, 6) + full.slice(8) : full.slice(0, 6);
}
