// Serie der eingetragenen Tage („Streak“) mit Marken und Textzeile, portiert aus AchievementRules und StreakCardState (D-100, D-107).

import type { DaySummary } from "./balance";
import { formatKcal } from "./format";
import { STREAK_TEXTS } from "./streakTexts";
import { type LogicalDate, daysBetween, minusDays, mondayOf, parseDate, weekOf } from "./time";
import { type DayCategory, type DayCell, byDate, dayCategory, dayCells, isEntered, isWeekTended } from "./weeks";

/** null = noch kein vergangener Tag; „waiting“ = gestern fehlt, die Serie bis vorgestern wartet auf den Nachtrag. */
export type Streak = { kind: "fresh" | "waiting" | "running"; days: number } | null;

/** Die Serie endet gestern, heute zählt nicht; ungültige Tage setzen sie fort. */
export function streak(days: ReadonlyMap<LogicalDate, DaySummary>, today: LogicalDate, startDate: LogicalDate): Streak {
  if (today <= startDate) return null;
  const runEndingAt = (end: LogicalDate) => {
    let n = 0;
    for (let d = end; d >= startDate && isEntered(days.get(d)); d = minusDays(d, 1)) n++;
    return n;
  };
  const running = runEndingAt(minusDays(today, 1));
  if (running > 0) return { kind: "running", days: running };
  const waiting = runEndingAt(minusDays(today, 2));
  return waiting > 0 ? { kind: "waiting", days: waiting } : { kind: "fresh", days: 0 };
}

/** Feste Marken, danach jeder volle Hunderter. */
const MILESTONES = [3, 7, 14, 30, 50, 100];
export const nextMilestone = (days: number): number => MILESTONES.find((m) => m > days) ?? (Math.floor(days / 100) + 1) * 100;
export const previousMilestone = (days: number): number => (days >= 100 ? Math.floor(days / 100) * 100 : MILESTONES.findLast((m) => m <= days) ?? 0);

/** In der Reihenfolge des Originals; die Position geht in die Wahl der Textvariante ein. */
export const STREAK_SITUATIONS = [
  "running", "running_one", "waiting", "fresh", "goal", "slight_deficit", "balanced", "surplus", "very_large_deficit", "invalid", "small_surplus",
] as const;
export type StreakSituation = (typeof STREAK_SITUATIONS)[number] & (DayCategory | "running" | "running_one" | "waiting" | "fresh");

export interface StreakCard {
  days: number;
  previous: number;
  next: number;
  /** Anteil zwischen den Marken, 0 bis 1. */
  progress: number;
  /** Laufende Woche Mo–So. */
  chain: DayCell[];
  situation: StreakSituation;
  text: string;
  tended: boolean;
}

/** null, solange es keinen vergangenen Tag seit dem Start gibt. Die Zeile gilt gestern, außer die Serie wartet oder beginnt neu. */
export function streakCard(days: readonly DaySummary[], today: LogicalDate, startDate: LogicalDate): StreakCard | null {
  const map = byDate(days);
  const state = streak(map, today, startDate);
  if (!state) return null;
  const yesterday = map.get(minusDays(today, 1));
  const category = yesterday ? dayCategory(yesterday) : null;
  const situation: StreakSituation = state.kind === "running" ? category ?? (state.days >= 2 ? "running" : "running_one") : state.kind;
  const number = situation === "running" ? daysText(state.days) : situation === "waiting" ? daysText(state.days, "Tagen") : formatKcal(yesterday?.balance ?? 0, true);
  const previous = previousMilestone(state.days);
  const next = nextMilestone(state.days);
  const monday = mondayOf(weekOf(today));
  return {
    days: state.days, previous, next, progress: (state.days - previous) / (next - previous),
    chain: dayCells(monday, map, startDate, today),
    situation, text: pickText(situation, today).replace("{}", number),
    tended: isWeekTended(map, monday, startDate, today),
  };
}

export const daysText = (n: number, plural = "Tage"): string => `${n} ${n === 1 ? "Tag" : plural}`;

/** Wechselt täglich und bleibt über den logischen Tag gleich. */
export function pickText(situation: StreakSituation, today: LogicalDate): string {
  const variants = STREAK_TEXTS[situation];
  return variants[pickVariant(daysBetween(parseDate("1970-01-01"), today) + STREAK_SITUATIONS.indexOf(situation), variants.length)]!;
}

/** Rest wie Kotlin floorMod, auch bei negativem `seed` ab 0. */
export const pickVariant = (seed: number, count: number): number => ((seed % count) + count) % count;
