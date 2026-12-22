// Regeln für Mahlzeiten, Gerichte und Getränke: Prüfung der Eingaben, Aufteilung der Gerichteliste, Getränkemengen (D-78)
// und Klickzähler (D-101). Portiert aus core-domain/intake und den ViewModels in feature-intake.

import type { Dish, DishOrigin, DrinkType, IntakeEntry, IntakeSource } from "./model";

export const MIN_KCAL_PER_ENTRY = 1;
export const MAX_KCAL_PER_ENTRY = 5000;
export const MAX_NAME_LENGTH = 60;
export const MIN_KCAL_PER_LITER = 1;
export const MAX_KCAL_PER_LITER = 9000;

/** Leer, zu lang, keine ganze Zahl, außerhalb der Grenzen, Name schon vergeben. */
export type IntakeError = "REQUIRED" | "TOO_LONG" | "INVALID" | "OUT_OF_RANGE" | "DUPLICATE";
export interface IntakeErrors { name?: IntakeError; kcal?: IntakeError }
export interface IntakeInput { name: string; kcal: number }
/** `input` ist genau dann gesetzt, wenn es keine Fehler gibt. */
export type Validated<I, E> = { input: I; errors: null } | { input: null; errors: E };

interface Named { id: string; name: string }
const lower = (s: string) => s.trim().toLowerCase();

export function nameError(name: string, existing: readonly Named[] = [], ownId?: string): IntakeError | undefined {
  const trimmed = name.trim();
  if (trimmed === "") return "REQUIRED";
  if (trimmed.length > MAX_NAME_LENGTH) return "TOO_LONG";
  return existing.some((e) => e.id !== ownId && lower(e.name) === lower(trimmed)) ? "DUPLICATE" : undefined;
}

export function wholeNumber(text: string, pattern: RegExp, min: number, max: number): number | IntakeError {
  const t = text.trim();
  if (t === "") return "REQUIRED";
  if (!pattern.test(t)) return "INVALID";
  const value = Number(t);
  return value < min || value > max ? "OUT_OF_RANGE" : value;
}

/** Eintrag oder Gericht; mit `existing` muss der Name dort eindeutig sein (ohne Groß-/Kleinschreibung, außer beim eigenen). */
export function validateIntake(name: string, kcalText: string, existing?: readonly Named[], ownId?: string): Validated<IntakeInput, IntakeErrors> {
  const kcal = wholeNumber(kcalText, /^-?\d{1,9}$/, MIN_KCAL_PER_ENTRY, MAX_KCAL_PER_ENTRY);
  const wrongName = nameError(name, existing, ownId);
  if (!wrongName && typeof kcal === "number") return { input: { name: name.trim(), kcal }, errors: null };
  return { input: null, errors: { ...(wrongName && { name: wrongName }), ...(typeof kcal === "string" && { kcal }) } };
}

const collator = new Intl.Collator("de");
/** Alphabetisch nach deutscher Sortierung, ohne Groß-/Kleinschreibung. */
export const byName = (a: { name: string }, b: { name: string }): number => collator.compare(a.name.toLowerCase(), b.name.toLowerCase());
export const matchesQuery = (item: { name: string }, query: string): boolean => item.name.toLowerCase().includes(lower(query));

/** Favoriten für die Liste, übrige Gerichte nach Suchtext gefiltert für „Gericht hinzufügen“ (D-113). */
export function splitDishes(dishes: readonly Dish[], query = ""): { favorites: Dish[]; others: Dish[] } {
  return {
    favorites: dishes.filter((d) => d.favorite).sort(byName),
    others: dishes.filter((d) => !d.favorite && matchesQuery(d, query)).sort(byName),
  };
}

/** Herkunft eines Gerichts, das aus einem Eintrag dieser Quelle entsteht. */
export const dishOriginOf = (source: IntakeSource): DishOrigin => (source === "PHOTO_AI" ? "PHOTO" : source === "BARCODE" ? "BARCODE" : "MANUAL");

export type OriginKind = DishOrigin | "DRINK";
/** Herkunftssymbol: Gericht-Einträge zeigen die Herkunft des Gerichts, gelöschte Gerichte den Zettel. */
export function originOf(entry: IntakeEntry, dishOrigins: ReadonlyMap<string, DishOrigin>): OriginKind {
  if (entry.source === "DRINK") return "DRINK";
  if (entry.source === "DISH") return (entry.dishId && dishOrigins.get(entry.dishId)) || "MANUAL";
  return dishOriginOf(entry.source);
}

export const sumKcal = (entries: readonly { kcal: number }[]): number => entries.reduce((sum, e) => sum + e.kcal, 0);

export const ALLOWED_ML: readonly number[] = [20, 100, 200, 330, 400, 500, 700, 750, 1000];
/** Standard für Getränke ohne gespeicherte Mengen (alte Sicherungen). */
export const DEFAULT_ML: readonly number[] = [200, 330, 500];

/** Nur erlaubte Mengen, aufsteigend; leer ergibt den Standard. */
export function sanitizeAmounts(amountsMl: readonly number[]): number[] {
  const valid = ALLOWED_ML.filter((ml) => amountsMl.includes(ml));
  return valid.length > 0 ? valid : [...DEFAULT_ML];
}

/** Klickzähler: ml → Anzahl. */
export type DrinkTaps = Record<string, number>;
export const MAX_TAP_COUNT = 999;

/** Entfernt Einträge mit unlesbarer Menge, ml <= 0 oder Anzahl <= 0 und kappt die Anzahl auf 999. */
export function normalizeTaps(raw: DrinkTaps): DrinkTaps {
  const result: DrinkTaps = {};
  for (const [key, n] of Object.entries(raw)) {
    const text = key.trim();
    const ml = /^[+-]?\d+$/.test(text) ? Number(text) : 0;
    if (ml > 0 && n > 0) result[String(ml)] = Math.min(n, MAX_TAP_COUNT);
  }
  return result;
}

/** Zählt einen Tipp auf `ml`. */
export const addTap = (taps: DrinkTaps, ml: number): DrinkTaps => normalizeTaps({ ...taps, [ml]: (taps[ml] ?? 0) + 1 });

/** Obergrenze je Getränk und Tag. */
export const MAX_ML_PER_DAY = 10_000;
/** Rechnet in ganzen Millilitern, damit keine Gleitkomma-Reste entstehen; bei 10 l ist Schluss. */
export const addLiters = (liters: number, ml: number): number => Math.min(Math.round(liters * 1000) + ml, MAX_ML_PER_DAY) / 1000;
/** Dezimalkomma ohne überflüssige Nullen (0,33 / 0,5 / 1). */
export const formatLiters = (liters: number): string => String(Math.round(liters * 1000) / 1000).replace(".", ",");
export const formatMl = (ml: number): string => formatLiters(ml / 1000);
export const drinkKcal = (liters: number, kcalPerLiter: number): number => Math.round(liters * kcalPerLiter);

export interface DrinkTypeInput { name: string; kcalPerLiter: number; amountsMl: number[] }
export interface DrinkTypeErrors extends IntakeErrors { amounts?: true }

export function validateDrinkType(
  name: string, kcalText: string, amountsMl: ReadonlySet<number>, existing: readonly Named[], ownId?: string,
): Validated<DrinkTypeInput, DrinkTypeErrors> {
  const wrongName = nameError(name, existing, ownId);
  const kcal = wholeNumber(kcalText, /^\d{1,5}$/, MIN_KCAL_PER_LITER, MAX_KCAL_PER_LITER);
  const amounts = ALLOWED_ML.filter((ml) => amountsMl.has(ml));
  const wrongAmounts = amounts.length === 0 || amounts.length !== amountsMl.size;
  if (!wrongName && typeof kcal === "number" && !wrongAmounts) {
    return { input: { name: name.trim(), kcalPerLiter: kcal, amountsMl: amounts }, errors: null };
  }
  return {
    input: null,
    errors: { ...(wrongName && { name: wrongName }), ...(typeof kcal === "string" && { kcal }), ...(wrongAmounts && { amounts: true as const }) },
  };
}

/** Menge und Zähler eines Getränks an einem Tag. */
export interface DrinkAmount { liters: number; taps: DrinkTaps }
export const drinksOf = (entries: readonly IntakeEntry[], typeId: string): IntakeEntry[] =>
  entries.filter((e) => e.source === "DRINK" && e.drinkTypeId === typeId);

/** Fasst mehrere Einträge desselben Getränks zusammen (kann nach einem Import vorkommen). */
export function drinkAmount(entries: readonly IntakeEntry[]): DrinkAmount {
  const taps: DrinkTaps = {};
  for (const e of entries) for (const [ml, n] of Object.entries(e.drinkTaps ?? {})) taps[ml] = (taps[ml] ?? 0) + n;
  return { liters: entries.reduce((sum, e) => sum + (e.liters ?? 0), 0), taps: normalizeTaps(taps) };
}

/** Karte eines Getränks; ohne `amountsMl`, wenn das Getränk aus der Verwaltung gelöscht wurde. */
export interface DrinkRow extends DrinkAmount { typeId: string; name: string; kcal: number; amountsMl: number[] }

/**
 * Karten eines Tages: Getränke mit Eintrag, dazu die in `extraIds` genannten mit 0 l.
 * `addable` sind die übrigen Getränke für „Getränk hinzufügen“.
 */
export function drinkRows(types: readonly DrinkType[], entries: readonly IntakeEntry[], extraIds: Iterable<string>): { rows: DrinkRow[]; addable: DrinkType[] } {
  const byId = new Map(types.map((t) => [t.id, t]));
  const drinks = entries.filter((e) => e.source === "DRINK");
  const saved = new Set(drinks.flatMap((e) => (e.drinkTypeId ? [e.drinkTypeId] : [])));
  const rows: DrinkRow[] = [...saved].map((typeId) => {
    const own = drinksOf(drinks, typeId);
    const type = byId.get(typeId);
    return { typeId, name: type?.name ?? own[0]!.name, kcal: sumKcal(own), amountsMl: type?.amountsMl ?? [], ...drinkAmount(own) };
  });
  for (const typeId of new Set(extraIds)) {
    const type = byId.get(typeId);
    if (type && !saved.has(typeId)) rows.push({ typeId, name: type.name, kcal: 0, amountsMl: type.amountsMl, liters: 0, taps: {} });
  }
  const shown = new Set(rows.map((r) => r.typeId));
  return { rows: rows.sort(byName), addable: types.filter((t) => !shown.has(t.id)).sort(byName) };
}
