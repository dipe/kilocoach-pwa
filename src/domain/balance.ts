// Tagesbilanz, Tagesstatus [T2], Woche [T6]/[T7] und kumulierte Bilanz [T8],
// portiert aus core-domain/balance. computeDaySummaries ersetzt den Flow ObserveDaySummaries als reine Funktion.

import { activityNetKcal, age, bmr as bmrOf, minIntake as minIntakeOf, tdee as tdeeOf } from "./energy";
import type { ActivityEntry, ActivityType, AppSettings, IntakeEntry, Profile, SettingsPeriod, WeightMeasurement } from "./model";
import { type LogicalDate, type WeekId, daysInWeek, maxDate, plusDays, sameWeek, weekOf } from "./time";
import { trendAt, trendSeries } from "./weight";

export type DayStatus = "OPEN" | "CLOSED" | "INVALID";

export interface DaySummary {
  date: LogicalDate;
  trendKg: number;
  bmr: number;
  baseFactor: number;
  targetDeficit: number;
  activityKcal: number;
  tdee: number;
  intakeKcal: number;
  minIntake: number;
  /** Zufuhr − TDEE; negativ = Defizit, [T5]. */
  balance: number;
  status: DayStatus;
}

/** Status: offen (heute/Zukunft/ohne Einträge), ungültig (unter Mindestzufuhr), sonst abgeschlossen. */
export function dayStatus(isPast: boolean, hasIntake: boolean, intakeKcal: number, minIntake: number): DayStatus {
  if (!isPast || !hasIntake) return "OPEN";
  return intakeKcal < minIntake ? "INVALID" : "CLOSED";
}

/** Periode mit dem größten validFrom ≤ date; davor die früheste; ohne Perioden null (D-8). */
export function settingsAt(date: LogicalDate, periods: readonly SettingsPeriod[]): SettingsPeriod | null {
  let best: SettingsPeriod | null = null;
  let earliest: SettingsPeriod | null = null;
  for (const p of periods) {
    if (p.validFrom <= date && (!best || p.validFrom > best.validFrom)) best = p;
    if (!earliest || p.validFrom < earliest.validFrom) earliest = p;
  }
  return best ?? earliest;
}

/** Netto-kcal eines Eintrags; fehlender Typ oder fehlendes MET ergibt 0. */
export function entryNetKcal(type: ActivityType | undefined, durationMin: number, bmr: number): number {
  return type?.met != null ? activityNetKcal(type.met, bmr, durationMin) : 0;
}

export interface DayInputs {
  profile: Profile | null;
  weights: readonly WeightMeasurement[];
  intake: readonly IntakeEntry[];
  activities: readonly ActivityEntry[];
  activityTypes: readonly ActivityType[];
  settings: AppSettings;
  periods: readonly SettingsPeriod[];
}

/** DaySummary je Tag von max(from, Starttag) bis to; leer, wenn Profil, Start, Perioden oder Gewicht fehlen (D-66). */
export function computeDaySummaries(inp: DayInputs, from: LogicalDate, to: LogicalDate, today: LogicalDate): DaySummary[] {
  const { profile } = inp;
  const startDate = inp.settings.startDate;
  if (!profile || !startDate || inp.periods.length === 0 || inp.weights.length === 0) return [];
  const first = maxDate(from, startDate);
  if (first > to) return [];

  const series = trendSeries(inp.weights);
  const types = new Map(inp.activityTypes.map((t) => [t.id, t]));
  const intakeByDay = groupBy(inp.intake, (e) => e.logicalDate);
  const actByDay = groupBy(inp.activities, (e) => e.logicalDate);

  const out: DaySummary[] = [];
  for (let date = first; date <= to; date = plusDays(date, 1)) {
    const trendKg = trendAt(date, series)!;
    const bmr = bmrOf(profile.sex, trendKg, profile.heightCm, age(profile.birthYear, date));
    const period = settingsAt(date, inp.periods)!;
    const activityKcal = (actByDay.get(date) ?? [])
      .filter((a) => !a.excluded)
      .reduce((s, a) => s + entryNetKcal(types.get(a.typeId), a.durationMin, bmr), 0);
    const tdee = tdeeOf(bmr, period.baseFactor, activityKcal);
    const minIntake = minIntakeOf(bmr);
    const dayIntake = intakeByDay.get(date) ?? [];
    const intakeKcal = dayIntake.reduce((s, e) => s + e.kcal, 0);
    out.push({
      date, trendKg, bmr, baseFactor: period.baseFactor, targetDeficit: period.targetDeficitKcal,
      activityKcal, tdee, intakeKcal, minIntake, balance: intakeKcal - tdee,
      status: dayStatus(date < today, dayIntake.length > 0, intakeKcal, minIntake),
    });
  }
  return out;
}

export const MIN_CLOSED_DAYS_PER_WEEK = 3;

export interface WeekSummary {
  week: WeekId;
  daysInWeek: number;
  closedDays: number;
  enoughData: boolean;
  avgBalance: number | null;
  sumBalance: number | null;
}

/** Wochenauswertung: n = Tage ab Start bis heute, x = abgeschlossene Tage; ab 3 Tagen ⌀ und Summe, [T7]. */
export function summarizeWeek(week: WeekId, days: readonly DaySummary[], startDate: LogicalDate, today: LogicalDate): WeekSummary {
  const n = daysInWeek(week, startDate).filter((d) => d <= today).length;
  const closed = days.filter((d) => d.status === "CLOSED" && d.date >= startDate && d.date <= today && sameWeek(weekOf(d.date), week));
  const x = closed.length;
  const enough = x >= MIN_CLOSED_DAYS_PER_WEEK;
  const sum = closed.reduce((s, d) => s + d.balance, 0);
  return { week, daysInWeek: n, closedDays: x, enoughData: enough, avgBalance: enough ? Math.round(sum / x) : null, sumBalance: enough ? sum : null };
}

export interface CumulativeSummary { closedDays: number; soll: number; ist: number; differenz: number; avgBalance: number | null }

/** Kumuliert seit Start nur über abgeschlossene Tage, [T8]/D-36. */
export function cumulativeBalance(days: readonly DaySummary[]): CumulativeSummary {
  const closed = days.filter((d) => d.status === "CLOSED");
  if (closed.length === 0) return { closedDays: 0, soll: 0, ist: 0, differenz: 0, avgBalance: null };
  const soll = -closed.reduce((s, d) => s + d.targetDeficit, 0);
  const ist = closed.reduce((s, d) => s + d.balance, 0);
  return { closedDays: closed.length, soll, ist, differenz: ist - soll, avgBalance: Math.round(ist / closed.length) };
}

function groupBy<T, K>(items: readonly T[], key: (t: T) => K): Map<K, T[]> {
  const m = new Map<K, T[]>();
  for (const it of items) {
    const k = key(it);
    const list = m.get(k);
    if (list) list.push(it);
    else m.set(k, [it]);
  }
  return m;
}
