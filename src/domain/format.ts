// Deutsche Zahlen- und Datumsformate, portiert aus core-ui/format und feature-profile/ProfileFormat.

import type { LogicalDate } from "./time";

/** Liest eine Dezimalzahl mit Komma oder Punkt; Tausenderpunkte, Einheiten und Exponenten ergeben null. */
export function parseDecimalDe(text: string): number | null {
  const t = text.trim();
  return /^-?(\d+[.,]?\d*|[.,]\d+)$/.test(t) ? Number(t.replace(",", ".")) : null;
}

const oneDecimal = new Intl.NumberFormat("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1, useGrouping: false });
export const formatOneDecimal = (value: number): string => oneDecimal.format(value);
export const formatKg = (value: number): string => `${formatOneDecimal(value)} kg`;

/** Ganze kcal mit Tausenderpunkt und echtem Minuszeichen; `signed` zeigt auch das Plus. */
export function formatKcal(value: number, signed = false): string {
  const digits = String(Math.abs(value)).replace(/\B(?=(\d{3})+$)/g, ".");
  const sign = value < 0 ? "−" : signed && value > 0 ? "+" : "";
  return `${sign}${digits} kcal`;
}

/** TT.MM.JJJJ */
export const formatDate = (d: LogicalDate): string => d.split("-").reverse().join(".");
