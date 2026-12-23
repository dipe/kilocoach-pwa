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

/** Ganze Zahl mit Tausenderpunkt, z. B. 8.234. */
export const formatWhole = (value: number): string => String(value).replace(/\B(?=(\d{3})+$)/g, ".");

/** Ganze kcal mit Tausenderpunkt und echtem Minuszeichen; `signed` zeigt auch das Plus, `unit = false` lässt „kcal“ weg. */
export function formatKcal(value: number, signed = false, unit = true): string {
  const digits = formatWhole(Math.abs(value));
  const sign = value < 0 ? "−" : signed && value > 0 ? "+" : "";
  return `${sign}${digits}${unit ? " kcal" : ""}`;
}

const twoDecimals = new Intl.NumberFormat("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: false });
/** Basisfaktor mit zwei Nachkommastellen, z. B. „1,20“. */
export const formatFactor = (value: number): string => twoDecimals.format(value);

/** kg/Woche mit Vorzeichen, z. B. „−0,40 kg/Woche“; ohne Wert „–“. */
export function formatWeeklyChange(kg: number | null): string {
  if (kg === null) return "–";
  const digits = twoDecimals.format(Math.abs(kg));
  const sign = digits === "0,00" ? "" : kg < 0 ? "−" : "+";
  return `${sign}${digits} kg/Woche`;
}

/** TT.MM.JJJJ */
export const formatDate = (d: LogicalDate): string => d.split("-").reverse().join(".");
