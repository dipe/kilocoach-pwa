// Mahlzeit aus Zutaten (D-57, D-58, D-102, D-104): Gewichte verteilen, Zutaten sperren, Portion wählen. Portiert aus core-domain/meal.
// Jede Funktion liefert einen neuen Stand; Unzulässiges liefert den unveränderten. Invariante: Summe der Gramm = totalGrams.

import { MAX_KCAL_PER_ENTRY, MIN_KCAL_PER_ENTRY } from "./intake";
import type { AppSettings, KcalSource, MealComponent, MealComposition, PortionChoice } from "./model";
import { kcalFor } from "./product";

/** Zusammensetzung in Bearbeitung; `totalOpen` (Schloss am Gesamtgewicht) wird nie gespeichert. */
export interface Meal extends MealComposition { totalOpen: boolean }
export interface PortionFactors { small: number; large: number }

export const PORTION_SMALL = { min: 0.5, max: 0.95 };
export const PORTION_LARGE = { min: 1.05, max: 2 };
export const PORTION_STEP = 0.05;
export const snapPortion = (value: number): number => Math.round(value * 20) / 20;
export const portionFactors = (s: Pick<AppSettings, "portionFactorSmall" | "portionFactorLarge">): PortionFactors =>
  ({ small: snapPortion(s.portionFactorSmall), large: snapPortion(s.portionFactorLarge) });

/** Verteilt `total` nach Gewichten auf ganze Zahlen (größte Reste, bei Gleichstand die Reihenfolge); nur Nullen ergeben gleiche Teile. */
export function largestRemainder(total: number, weights: readonly number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  const w = sum === 0 ? weights.map(() => 1) : weights;
  const all = sum === 0 ? weights.length : sum;
  const floors = w.map((x) => Math.floor((total * x) / all));
  const rest = total - floors.reduce((a, b) => a + b, 0);
  const winners = new Set(w.map((x, i) => ({ i, r: (total * x) % all })).sort((a, b) => b.r - a.r || a.i - b.i).slice(0, rest).map((x) => x.i));
  return floors.map((f, i) => (winners.has(i) ? f + 1 : f));
}

const gramsOf = (components: readonly MealComponent[]): number => components.reduce((sum, c) => sum + c.grams, 0);
const lockedGrams = (m: Meal, exceptId?: string) => gramsOf(m.components.filter((c) => c.locked && c.id !== exceptId));
const change = (m: Meal, id: string, changes: Partial<MealComponent>): Meal =>
  ({ ...m, components: m.components.map((c) => (c.id === id ? { ...c, ...changes } : c)) });

export const emptyMeal = (name = ""): Meal => ({
  name, components: [], totalGrams: 0, portion: "MEDIUM", baseline: { components: [], totalGrams: 0 }, editable: true, fallbackKcal: null, portionFactor: 1, totalOpen: false,
});
export const mealOf = (composition: MealComposition): Meal => ({ ...composition, totalOpen: false });
export function toStored({ totalOpen: _, ...composition }: Meal): MealComposition {
  return composition;
}

/** Gerundet wird erst die Summe (D-15). Ohne Zutaten aus einer KI-Schätzung zählt deren Gesamtwert mal Faktor. */
export const mealKcal = (m: MealComposition): number =>
  Math.round(m.editable ? m.components.reduce((sum, c) => sum + kcalFor(c.grams, c.kcalPer100g), 0) : m.portionFactor * (m.fallbackKcal ?? 0));
export const componentKcal = (c: MealComponent): number => Math.round(kcalFor(c.grams, c.kcalPer100g));
export const isMealKcal = (kcal: number): boolean => kcal >= MIN_KCAL_PER_ENTRY && kcal <= MAX_KCAL_PER_ENTRY;

/** Das Gesamtgewicht ist nur änderbar, solange eine Zutat frei ist. */
export const totalEditable = (m: Meal): boolean => m.editable && m.components.some((c) => !c.locked);

/** Höchstgewicht einer Zutat bei festem Gesamtgewicht; ohne andere freie Zutat unbegrenzt. */
export const maxGramsFor = (m: Meal, id: string): number =>
  m.totalOpen || !m.components.some((c) => c.id !== id && !c.locked) ? Infinity : m.totalGrams - lockedGrams(m, id);

/** Verteilt, was die gesperrten Zutaten übrig lassen, nach aktuellem Gewicht auf die freien. */
function distribute(m: Meal, totalGrams: number): Meal {
  const free = m.components.filter((c) => !c.locked);
  if (free.length === 0) return { ...m, totalGrams };
  const shares = largestRemainder(totalGrams - lockedGrams(m), free.map((c) => c.grams));
  return { ...m, totalGrams, components: m.components.map((c) => (c.locked ? c : { ...c, grams: shares[free.indexOf(c)]! })) };
}

/** Setzt und sperrt eine Zutat; `clampedTo` nennt die Grenze, wenn der Wert gekappt wurde. */
export function setComponentGrams(m: Meal, id: string, grams: number): { meal: Meal; clampedTo: number | null } {
  if (!m.editable || !m.components.some((c) => c.id === id)) return { meal: m, clampedTo: null };
  const g = Math.min(Math.max(grams, 0), maxGramsFor(m, id));
  const edited = change(m, id, { grams: g, locked: true });
  const clampedTo = g < grams ? g : null;
  if (m.totalOpen) return { meal: { ...edited, totalGrams: gramsOf(edited.components), portion: "ADJUSTED" }, clampedTo };
  const others = m.components.some((c) => c.id !== id && !c.locked);
  return { meal: others ? distribute(edited, m.totalGrams) : { ...edited, totalGrams: gramsOf(edited.components) }, clampedTo };
}

const withTotal = (m: Meal, grams: number): Meal => distribute(m, Math.max(grams, lockedGrams(m)));
export const setTotalGrams = (m: Meal, grams: number): Meal => (totalEditable(m) ? { ...withTotal(m, grams), portion: "ADJUSTED" } : m);
export const toggleTotalLock = (m: Meal): Meal => (m.editable ? { ...m, totalOpen: !m.totalOpen } : m);
export const toggleLock = (m: Meal, id: string): Meal => (m.editable ? { ...m, components: m.components.map((c) => (c.id === id ? { ...c, locked: !c.locked } : c)) } : m);

export interface Food { name: string; kcalPer100g: number; source: KcalSource; blsCode: string | null }

/** Neue Zutat, gesperrt; das Gesamtgewicht wächst mit. */
export function addComponent(m: Meal, food: Food, grams: number): Meal {
  if (!m.editable) return m;
  let n = m.components.length;
  while (m.components.some((c) => c.id === `c${n}`)) n++;
  return { ...m, components: [...m.components, { id: `c${n}`, ...food, grams, locked: true }], totalGrams: m.totalGrams + grams };
}
/** Die letzte Zutat bleibt. */
export function removeComponent(m: Meal, id: string): Meal {
  const removed = m.components.find((c) => c.id === id);
  if (!m.editable || !removed || m.components.length <= 1) return m;
  return { ...m, components: m.components.filter((c) => c !== removed), totalGrams: m.totalGrams - removed.grams };
}
/** Anderes Lebensmittel oder anderer Brennwert; Gewicht und Sperre bleiben. */
export const setFood = (m: Meal, id: string, food: Food): Meal => (m.editable ? change(m, id, food) : m);

/** Portion bezogen auf das Ausgangsgewicht; gesperrte Zutaten bleiben, der Rest wird verteilt. */
export function applyPortion(m: Meal, choice: Exclude<PortionChoice, "ADJUSTED">, factors: PortionFactors): Meal {
  const portionFactor = choice === "SMALL" ? factors.small : choice === "LARGE" ? factors.large : 1;
  const scaled = m.editable ? withTotal(m, Math.round(portionFactor * m.baseline.totalGrams)) : m;
  return { ...scaled, portion: choice, portionFactor };
}

/** Zurück zum Ausgangsstand, ohne Sperren. */
export const resetMeal = (m: Meal): Meal => ({
  ...m, components: m.baseline.components.map((c) => ({ ...c, locked: false })), totalGrams: m.baseline.totalGrams, portion: "MEDIUM", portionFactor: 1, totalOpen: false,
});

/** Macht den aktuellen Stand zum Ausgangsstand für Portion und „Zurücksetzen“ (beim Speichern als Gericht oder neue Mahlzeit). */
export function rebaseMeal(m: Meal): Meal {
  if (!m.editable) return m;
  const components = m.components.map((c) => ({ ...c, locked: false }));
  return { ...m, components, baseline: { components, totalGrams: m.totalGrams }, portion: "MEDIUM", portionFactor: 1, totalOpen: false };
}
