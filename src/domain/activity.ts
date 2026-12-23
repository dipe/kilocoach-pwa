// Regeln für Aktivitäten: Prüfung von Typen und Einträgen, Schritte in Minuten (D-96), Tagesliste mit abgeleiteten kcal.
// Portiert aus core-domain/activity und dem ActivityViewModel. kcal werden nie gespeichert.

import { entryNetKcal } from "./balance";
import { type IntakeError, type Validated, nameError, wholeNumber } from "./intake";
import type { ActivityEntry, ActivityType } from "./model";
import { ACTIVITY_TYPE_SEEDS } from "./seeds";

export const MET_MIN = 1;
export const MET_MAX = 23;
export const DURATION_MIN = 1;
export const DURATION_MAX = 600;
/** Vorbelegung, solange es keinen Eintrag des Typs gibt (D-62). */
export const DEFAULT_DURATION_MIN = 30;
/** Nur PWA: Schritte werden von Hand eingetragen, weil es im Web kein Health Connect gibt. */
export const STEPS_MAX = 100_000;
export const STEPS_PER_MINUTE = 100;
const HC_WALKING_TYPE = 79;

export interface ActivityTypeInput { name: string; met: number }
export interface ActivityTypeErrors { name?: IntakeError; met?: IntakeError }

function metValue(text: string): number | IntakeError {
  const t = text.trim().replace(",", ".");
  if (t === "") return "REQUIRED";
  if (!/^\d{1,9}(\.\d{1,6})?$/.test(t)) return "INVALID";
  const value = Number(t);
  return value < MET_MIN || value > MET_MAX ? "OUT_OF_RANGE" : value;
}

/** Name eindeutig ohne Groß-/Kleinschreibung (außer beim eigenen), MET 1 bis 23 mit Komma oder Punkt. */
export function validateActivityType(name: string, metText: string, existing: readonly ActivityType[], ownId?: string): Validated<ActivityTypeInput, ActivityTypeErrors> {
  const wrongName = nameError(name, existing, ownId);
  const met = metValue(metText);
  if (!wrongName && typeof met === "number") return { input: { name: name.trim(), met }, errors: null };
  return { input: null, errors: { ...(wrongName && { name: wrongName }), ...(typeof met === "string" && { met }) } };
}

/** Ganze Minuten 1 bis 600 oder der Fehler. */
export const parseDuration = (text: string): number | IntakeError => wholeNumber(text, /^\d{1,9}$/, DURATION_MIN, DURATION_MAX);
/** Ganze Schritte oder der Fehler; Tausenderpunkte wie in „8.234“ sind erlaubt. */
export const parseSteps = (text: string): number | IntakeError =>
  wholeNumber(/^\d{1,3}(\.\d{3})+$/.test(text.trim()) ? text.replaceAll(".", "") : text, /^\d{1,9}$/, 1, STEPS_MAX);

/** Minuten aus den Schritten über dem Sockel, kaufmännisch gerundet: 100 Schritte = 1 Minute. */
export const stepsToMinutes = (steps: number, baseline: number): number => (steps <= baseline ? 0 : Math.round((steps - baseline) / STEPS_PER_MINUTE));

/**
 * Der Typ für Schritte: laut Health-Connect-Kennung „Gehen“, sonst der Start-Typ „Gehen“, sonst ein Typ mit diesem Namen.
 * Das Letzte gibt es im Original nicht: Dort fehlt der Typ dauerhaft, wenn man ihn einmal gelöscht hat.
 */
export const walkingType = (types: readonly ActivityType[]): ActivityType | undefined => {
  const seed = ACTIVITY_TYPE_SEEDS[0]!;
  return types.find((t) => t.hcExerciseType === HC_WALKING_TYPE) ?? types.find((t) => t.id === seed.id)
    ?? types.find((t) => t.name.trim().toLowerCase() === seed.name.toLowerCase());
};

/** Schritte-Eintrag aus Health Connect (Android-Sicherung): nicht änderbar, nur an- und abschaltbar. */
export const isSyncedSteps = (e: ActivityEntry): boolean => e.source === "HEALTH_CONNECT" && (e.externalId?.startsWith("steps-") ?? false);
/** Von Hand eingetragene Tagesschritte. */
export const isManualSteps = (e: ActivityEntry): boolean => e.source === "MANUAL" && e.steps != null;

export interface ActivityRow {
  entry: ActivityEntry;
  type: ActivityType | undefined;
  /** Gerundet; null, wenn der Grundumsatz fehlt oder der Eintrag nicht mitzählt. */
  kcal: number | null;
  /** Schritte und ein von Hand eingetragener Spaziergang am selben Tag. */
  possiblyDouble: boolean;
}

/** Tagesliste in Reihenfolge der letzten Änderung; die Summe wird erst am Ende gerundet. */
export function activityRows(entries: readonly ActivityEntry[], types: readonly ActivityType[], bmr: number | null): { rows: ActivityRow[]; sumKcal: number | null } {
  const byId = new Map(types.map((t) => [t.id, t]));
  const net = (e: ActivityEntry) => (bmr === null || e.excluded ? null : entryNetKcal(byId.get(e.typeId), e.durationMin, bmr));
  const isDouble = (e: ActivityEntry) => (isSyncedSteps(e) || isManualSteps(e))
    && entries.some((o) => o.id !== e.id && o.source === "MANUAL" && o.typeId === e.typeId && o.logicalDate === e.logicalDate);
  const rows = [...entries]
    .sort((a, b) => (a.updatedAt === b.updatedAt ? (a.id < b.id ? -1 : 1) : a.updatedAt < b.updatedAt ? -1 : 1))
    .map((entry) => {
      const kcal = net(entry);
      return { entry, type: byId.get(entry.typeId), kcal: kcal === null ? null : Math.round(kcal), possiblyDouble: isDouble(entry) };
    });
  return { rows, sumKcal: bmr === null ? null : Math.round(entries.reduce((sum, e) => sum + (net(e) ?? 0), 0)) };
}
