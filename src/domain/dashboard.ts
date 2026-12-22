// Regeln für Startseite und Tagescheck: Hinweise auf offene Tage und fehlendes Gewicht, Zustand der Startseite, Farbton der Bilanz, Ringanteile.
// Portiert aus OpenDaysNotice, WeightReminder, DashboardUiState, BalanceTone, BalanceRing und DayRainbow.

import { type DaySummary, type WeekSummary, summarizeWeek } from "./balance";
import { type LogicalDate, daysBetween, maxDate, minusDays, weekOf } from "./time";

/** So viele Tage vor heute werden auf fehlende Einträge geprüft; das deckt auch die laufende Woche ab. */
export const OPEN_DAYS_WINDOW = 7;
export const WEIGHT_DUE_AFTER_DAYS = 2;
/** Größere Defizite erscheinen grau statt grün: sie sind kein Erfolg. */
const GOAL_MIN_BALANCE = -500;

/** Vergangene Tage ohne Einträge in den 7 Tagen vor heute, nie vor dem Starttag, aufsteigend. */
export function openPastDays(days: readonly DaySummary[], today: LogicalDate, startDate: LogicalDate): LogicalDate[] {
  const from = maxDate(minusDays(today, OPEN_DAYS_WINDOW), startDate);
  return [...new Set(days.filter((d) => d.status === "OPEN" && d.date >= from && d.date < today).map((d) => d.date))].sort();
}

/** Tage seit der letzten Messung, wenn der Hinweis fällig ist, sonst null; ohne Messung zählt der Profiltag. */
export function weightDueDays(last: LogicalDate | null, today: LogicalDate, profileCreated: LogicalDate): number | null {
  const days = daysBetween(last ?? profileCreated, today);
  return days >= WEIGHT_DUE_AFTER_DAYS ? days : null;
}

export interface DashboardState {
  today: DaySummary;
  activityKcal: number;
  nothingLogged: boolean;
  openDays: LogicalDate[];
  week: WeekSummary;
}

/** Zustand der Startseite; null, solange es für heute keine Tageswerte gibt. */
export function dashboardState(days: readonly DaySummary[], today: LogicalDate, startDate: LogicalDate): DashboardState | null {
  const day = days.find((d) => d.date === today);
  if (!day) return null;
  return {
    today: day,
    activityKcal: Math.round(day.activityKcal),
    nothingLogged: day.intakeKcal === 0 && day.activityKcal === 0,
    openDays: openPastDays(days, today, startDate),
    week: summarizeWeek(weekOf(today), days, startDate, today),
  };
}

export type BalanceTone = "muted" | "deficit" | "neutral" | "surplus";

export function balanceTone(balance: number, invalid: boolean): BalanceTone {
  if (invalid || balance < GOAL_MIN_BALANCE) return "muted";
  return balance < 0 ? "deficit" : balance === 0 ? "neutral" : "surplus";
}

/** Tagescheck-Ring, Anteile 0 bis 1: Zufuhr am Verbrauch und der Überschuss über 100 %. */
export function balanceSweeps(intake: number, tdee: number): { intake: number; surplus: number } {
  if (tdee <= 0 || intake <= 0) return { intake: 0, surplus: 0 };
  const ratio = intake / tdee;
  return { intake: Math.min(ratio, 1), surplus: Math.min(Math.max(ratio - 1, 0), 1) };
}

/** Ringe der Startseite, Anteile 0 bis 1 auf gemeinsamer Skala: Verbrauch (Grund und Aktivität) und Zufuhr. */
export function daySweeps(intake: number, tdee: number, activity: number): { base: number; activity: number; intake: number } {
  const used = Math.max(tdee, 0);
  const eaten = Math.max(intake, 0);
  const scale = Math.max(used, eaten);
  if (scale === 0) return { base: 0, activity: 0, intake: 0 };
  const act = Math.min(Math.max(activity, 0), used);
  return { base: (used - act) / scale, activity: act / scale, intake: eaten / scale };
}
