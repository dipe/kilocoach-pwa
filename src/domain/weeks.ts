// Wochenauswertung: Kategorie eines Tages, Tageszellen Mo–So, Wochenplaketten, Wochenfächer und Wochenkarten.
// Portiert aus AchievementRules (core-domain), WeeksUiState, WeekFanSegments (feature-dashboard) und WeekFan (core-ui).

import { type CumulativeSummary, type DaySummary, type WeekSummary, cumulativeBalance, summarizeWeek } from "./balance";
import { type BalanceTone, balanceTone } from "./dashboard";
import { type LogicalDate, daysInWeek, isoDayOfWeek, maxDate, mondayOf, plusDays, weekOf } from "./time";

/** Untergrenze des Tagesziels; darunter ist das Defizit „sehr groß“. */
const GOAL_MIN_BALANCE = -500;
/** Tagesziel ab 80 % des Zieldefizits. */
const GOAL_FACTOR_PERCENT = 80;
const SMALL_SURPLUS_MAX = 200;
/** Eingetragene Tage für „Woche gepflegt“. */
const TENDED_WEEK_DAYS = 5;

export const WEEKDAYS_SHORT = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"] as const;
export const WEEKDAYS_LONG = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"] as const;

export type DayCategory = "goal" | "slight_deficit" | "balanced" | "small_surplus" | "surplus" | "very_large_deficit" | "invalid";

/** Eingetragen = vergangener Tag mit Mahlzeit, auch wenn er ungültig ist. */
export const isEntered = (day: DaySummary | undefined): boolean => day !== undefined && day.status !== "OPEN";

/** Tagesziel: abgeschlossen und zwischen −500 kcal und 80 % des Zieldefizits. */
export const isGoalReached = (d: DaySummary): boolean =>
  d.status === "CLOSED" && d.balance >= GOAL_MIN_BALANCE && 100 * d.balance <= -GOAL_FACTOR_PERCENT * d.targetDeficit;

/** null bei offenen Tagen. */
export function dayCategory(d: DaySummary): DayCategory | null {
  if (d.status === "OPEN") return null;
  if (d.status === "INVALID") return "invalid";
  if (d.balance < GOAL_MIN_BALANCE) return "very_large_deficit";
  if (isGoalReached(d)) return "goal";
  if (d.balance < 0) return "slight_deficit";
  if (d.balance === 0) return "balanced";
  return d.balance <= SMALL_SURPLUS_MAX ? "small_surplus" : "surplus";
}

export const byDate = (days: readonly DaySummary[]): Map<LogicalDate, DaySummary> => new Map(days.map((d) => [d.date, d]));

// ---- Tageszellen ----

export type DayCellKind = "empty" | "open" | "balanced" | "deficit" | "surplus" | "very_large_deficit" | "invalid";
export type DayPhase = "before_start" | "past" | "today" | "future";
/** `kind` und `kcal` gelten für vergangene Tage ab dem Start; alle anderen sind „empty“. */
export interface DayCell { date: LogicalDate; phase: DayPhase; kind: DayCellKind; kcal: number }

const KINDS: Record<DayCategory, DayCellKind> = {
  goal: "deficit", slight_deficit: "deficit", balanced: "balanced", small_surplus: "surplus", surplus: "surplus",
  very_large_deficit: "very_large_deficit", invalid: "invalid",
};

/** 7 Zellen Mo–So. */
export function dayCells(monday: LogicalDate, days: ReadonlyMap<LogicalDate, DaySummary>, startDate: LogicalDate, today: LogicalDate): DayCell[] {
  return WEEKDAYS_SHORT.map((_, i) => {
    const date = plusDays(monday, i);
    const phase: DayPhase = date === today ? "today" : date > today ? "future" : date < startDate ? "before_start" : "past";
    if (phase !== "past") return { date, phase, kind: "empty", kcal: 0 };
    const day = days.get(date);
    const category = day ? dayCategory(day) : null;
    return category ? { date, phase, kind: KINDS[category], kcal: day!.balance } : { date, phase, kind: "open", kcal: 0 };
  });
}

/** Farbton einer Zelle, in Tagesleiste, Fächer und Streak-Kette gleich. */
export function cellTone(kind: DayCellKind): BalanceTone {
  if (kind === "deficit" || kind === "surplus") return kind;
  return kind === "empty" || kind === "balanced" ? "neutral" : "muted";
}

// ---- Wochenfächer ----

/** Radiale Füllung eines Tages: Betrag durch das doppelte Zieldefizit, 0,15 bis 1; ohne Zieldefizit voll. */
export const fanFill = (balance: number, targetDeficit: number): number =>
  targetDeficit <= 0 ? 1 : Math.min(Math.max(Math.abs(balance) / (2 * targetDeficit), 0.15), 1);

/** `tone` null = nur Umriss (offen oder künftig). */
export interface FanSegment { tone: BalanceTone | null; fill: number; isToday: boolean }

/** Vergangene Tage aus den Zellen, heute aus der laufenden Bilanz. */
export function fanSegments(cells: readonly DayCell[], todayBalance: number, nothingLogged: boolean, targetDeficit: number): FanSegment[] {
  return cells.map(({ phase, kind, kcal }) => {
    const isToday = phase === "today";
    if (isToday ? nothingLogged : kind === "empty" || kind === "open") return { tone: null, fill: 0, isToday };
    return isToday
      ? { tone: balanceTone(todayBalance, false), fill: fanFill(todayBalance, targetDeficit), isToday }
      : { tone: cellTone(kind), fill: fanFill(kcal, targetDeficit), isToday };
  });
}

/** Teilt den oberen Halbkreis von links nach rechts; Winkel in Grad, 180 = links, im Uhrzeigersinn. */
export function fanWedges(count: number, gap = 2): { start: number; sweep: number }[] {
  const slot = 180 / count;
  const sweep = Math.max(slot - gap, 0);
  return Array.from({ length: count }, (_, i) => ({ start: 180 + slot * i + (slot - sweep) / 2, sweep }));
}

// ---- Wochenkarten ----

/** Eingetragene Tage der Woche bis gestern: mindestens 5, in kürzeren Startwochen alle. */
export function isWeekTended(days: ReadonlyMap<LogicalDate, DaySummary>, monday: LogicalDate, startDate: LogicalDate, today: LogicalDate): boolean {
  const week = daysInWeek(weekOf(monday), startDate);
  if (week.length === 0) return false;
  return week.filter((d) => d < today && isEntered(days.get(d))).length >= Math.min(TENDED_WEEK_DAYS, week.length);
}

export interface WeekCard {
  summary: WeekSummary;
  /** Angezeigter Zeitraum: erste Woche ab dem Starttag, laufende bis heute. */
  from: LogicalDate;
  to: LogicalDate;
  cells: DayCell[];
  tended: boolean;
  slightlyNegative: boolean;
  goalDays: number;
}

export interface WeeksState { cumulative: CumulativeSummary; weeks: WeekCard[] }

/** Alle Wochen seit dem Start, neueste zuerst; `days` reicht vom Starttag bis heute. */
export function weeksState(days: readonly DaySummary[], startDate: LogicalDate, today: LogicalDate): WeeksState {
  const map = byDate(days);
  const weeks: WeekCard[] = [];
  for (let monday = mondayOf(weekOf(startDate)); monday <= today; monday = plusDays(monday, 7)) {
    const sunday = plusDays(monday, 6);
    const cells = dayCells(monday, map, startDate, today);
    const own = cells.flatMap((c) => map.get(c.date) ?? []);
    const summary = summarizeWeek(weekOf(monday), own, startDate, today);
    const average = summary.avgBalance;
    weeks.push({
      summary, from: maxDate(monday, startDate), to: sunday < today ? sunday : today, cells,
      tended: isWeekTended(map, monday, startDate, today),
      slightlyNegative: average !== null && average >= GOAL_MIN_BALANCE && average < 0,
      goalDays: own.filter(isGoalReached).length,
    });
  }
  return { cumulative: cumulativeBalance(days), weeks: weeks.reverse() };
}

/** Zeitraum wie „Mo 24.11. – So 30.11.“. */
export const formatWeekPeriod = (from: LogicalDate, to: LogicalDate): string => `${formatDay(from)} – ${formatDay(to)}`;
const formatDay = (d: LogicalDate) => `${WEEKDAYS_SHORT[isoDayOfWeek(d) - 1]} ${d.slice(8)}.${d.slice(5, 7)}.`;
