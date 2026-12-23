// Rezept aus eingefügtem Text: Die KI ordnet jeder Zeile Lebensmittel und Gramm zu, die Brennwerte kommen aus dem BLS.
// Gibt es im Original nicht. Gerechnet wird mit dem ganzen Rezept, gespeichert wird ein Gericht für eine Portion.

import { type Food, type Meal, mealKcal, mealOf } from "./composition";
import { firstObject, isObject, numberOf, textOf } from "./estimate";
import { type IndexedFood, strictMatches } from "./food";
import { formatKcal, formatWhole } from "./format";
import { MAX_NAME_LENGTH } from "./intake";
import type { MealComponent } from "./model";
import { MAX_KCAL_PER_100G, kcalFor } from "./product";

export const MAX_RECIPE_CHARS = 8000;
export const MAX_SERVINGS = 50;
const MAX_ITEMS = 60;
export const MAX_ITEM_GRAMS = 20_000;

/** Von der KI erkannte Zutat; `line` zählt die Zeilen des Rezepts ab 0. */
export interface ParsedItem { line: number; names: string[]; grams: number; kcalPer100g: number }
export interface ParsedRecipe { name: string; servings: number | null; items: ParsedItem[] }
export interface RecipeItem extends Food { id: string; line: number | null; grams: number }
/** `lines` ist der eingefügte Text ohne frühere kcal-Angaben, `items` die Zutaten für alle Portionen. */
export interface Recipe { name: string; servings: number | null; lines: string[]; items: RecipeItem[] }

// ---- Text lesen und schreiben ----

const TOTAL_PREFIX = "Kilocoach:";
const NOTE = /\s*\[[\d.]+ g, [\d.]+ kcal(?:, geschätzt)?\]\s*$/;

/** Zeilen des Rezepts. Angaben, die [recipeText] angehängt hat, fallen weg, damit sich der Text wieder einfügen lässt. */
export function recipeLines(text: string): string[] {
  const lines = text.split(/\r?\n/).filter((l) => !l.trimStart().startsWith(TOTAL_PREFIX)).map((l) => l.replace(NOTE, "").trimEnd());
  while (lines.length > 0 && !lines[0]!.trim()) lines.shift();
  while (lines.length > 0 && !lines.at(-1)!.trim()) lines.pop();
  return lines;
}

/** Das eingefügte Rezept, ergänzt um Gramm und kcal je Zeile und die Summen. */
export function recipeText({ lines, items, servings }: Recipe): string {
  const note = (own: RecipeItem[]) =>
    ` [${formatWhole(own.reduce((sum, i) => sum + i.grams, 0))} g, ${formatKcal(itemsKcal(own))}${own.some((i) => i.source === "AI") ? ", geschätzt" : ""}]`;
  const body = lines.map((text, line) => {
    const own = items.filter((i) => i.line === line);
    return own.length > 0 ? text + note(own) : text;
  });
  const added = items.filter((i) => i.line === null).map((i) => `* ${i.name}${note([i])}`);
  const portion = servings ? `, pro Portion ${formatKcal(portionKcal(items, servings))} (${servings} ${servings === 1 ? "Portion" : "Portionen"})` : "";
  return [...body, ...added, "", `${TOTAL_PREFIX} gesamt ${formatKcal(itemsKcal(items))}${portion}`].join("\n");
}

// ---- KI ----

export const recipePrompt = (lines: readonly string[]): string => `Unten steht ein Rezept mit nummerierten Zeilen. Ordne jeder Zutat Lebensmittel und Gewicht zu.
Regeln:
- "servings": Zahl der Portionen oder Personen, wenn sie im Text steht, sonst null. "name": Name des Gerichts, wenn er im Text steht, sonst "".
- "items": jede Zutat mit der Nummer ihrer Zeile ("line"). Nennt eine Zeile mehrere Zutaten, gib jede einzeln an. Bei Alternativen ("oder") nimm die erste. Zubereitungsschritte, Überschriften und Angaben ohne Zutat lässt du weg.
- "names": ein bis drei Bezeichnungen des Lebensmittels, die beste zuerst, wie im Bundeslebensmittelschlüssel und ohne Marken, Farben und Größen, z. B. ["Karotte roh"], ["Rind Gulasch roh"], ["Speisezwiebel roh", "Zwiebel roh"], ["Rapsöl"], ["Tomate Konserve"].
- Nenne den Zustand, in dem die Zutat abgewogen wird: rohes Fleisch und Gemüse sowie trockene Nudeln, Reis, Hülsenfrüchte und Getreide sind "roh", Trockenobst ist "getrocknet".
- "grams": essbares Gewicht in Gramm für das ganze Rezept, nicht pro Portion. Rechne Stück, EL, TL, Bund, Dose, ml usw. um (1 EL Öl = 10 g, 1 TL = 5 g). Fehlt die Menge, z. B. bei Salz oder Öl zum Braten, schätze eine übliche.
- "kcalPer100g": Brennwert dieses Lebensmittels in diesem Zustand.
Antworte ausschließlich mit JSON, ohne Erklärung und ohne Markdown, genau in dieser Form:
{"name": "", "servings": 4, "items": [{"line": 3, "names": ["Rapsöl"], "grams": 20, "kcalPer100g": 900}]}

Rezept:
${lines.map((l, i) => `${i + 1}: ${l}`).join("\n")}`;

/** Wertet die Antwort aus; null, wenn keine Zutat brauchbar ist. */
export function parseRecipe(text: string, lineCount: number): ParsedRecipe | null {
  const obj = firstObject(text);
  if (!obj || !Array.isArray(obj.items)) return null;
  const items = obj.items.map((v): ParsedItem | null => {
    if (!isObject(v)) return null;
    const names = (Array.isArray(v.names) ? v.names : [v.names]).map(textOf).filter((n) => n && n.length <= MAX_NAME_LENGTH).slice(0, 3);
    const [line, grams, kcalPer100g] = [numberOf(v.line), numberOf(v.grams), numberOf(v.kcalPer100g)];
    if (names.length === 0 || line === null || !Number.isInteger(line) || line < 1 || line > lineCount) return null;
    if (grams === null || grams <= 0 || grams > MAX_ITEM_GRAMS || kcalPer100g === null || kcalPer100g < 0 || kcalPer100g > MAX_KCAL_PER_100G) return null;
    return { line: line - 1, names, grams: Math.max(1, Math.round(grams)), kcalPer100g };
  }).filter((i) => i !== null).slice(0, MAX_ITEMS);
  const servings = numberOf(obj.servings);
  return items.length === 0 ? null
    : { name: textOf(obj.name).slice(0, MAX_NAME_LENGTH).trim(), servings: servings !== null && isServings(servings) ? servings : null, items };
}

/** So weit darf ein BLS-Wert vom Richtwert der KI abweichen. Darüber ist es meist ein anderes Lebensmittel oder roh statt gekocht. */
const plausible = (a: number, b: number) => Math.abs(a - b) <= Math.max(40, 0.35 * Math.max(a, b));

/** Erster passender BLS-Eintrag mit plausiblem Brennwert; sonst gilt der Wert der KI. */
export function resolveFood({ names, kcalPer100g }: Pick<ParsedItem, "names" | "kcalPer100g">, foods: readonly IndexedFood[]): Food {
  for (const name of names) {
    const match = strictMatches(foods, name).find((f) => plausible(f.kcalPer100g, kcalPer100g));
    if (match) return { name: match.name, kcalPer100g: match.kcalPer100g, source: "BLS", blsCode: match.code };
  }
  return { name: names[0]!, kcalPer100g, source: "AI", blsCode: null };
}

export const recipeOf = (parsed: ParsedRecipe, lines: string[], foods: readonly IndexedFood[]): Recipe => ({
  name: parsed.name, servings: parsed.servings, lines,
  items: parsed.items.map((p, i) => ({ id: `r${i}`, line: p.line, grams: p.grams, ...resolveFood(p, foods) })),
});

/** Nicht leere Zeilen, zu denen es keine Zutat gibt: Überschriften, Zubereitung oder etwas, das die KI übersehen hat. */
export const unusedLines = ({ lines, items }: Recipe): string[] => lines.filter((l, i) => l.trim() && !items.some((x) => x.line === i));

// ---- Rechnen ----

export const isServings = (n: number): boolean => Number.isInteger(n) && n >= 1 && n <= MAX_SERVINGS;
export const itemsKcal = (items: readonly RecipeItem[]): number => Math.round(items.reduce((sum, i) => sum + kcalFor(i.grams, i.kcalPer100g), 0));

/** Gericht für eine Portion. Die Gramm sind ganze Zahlen wie im Backup-Format, mindestens 1. */
export function portionMeal(name: string, items: readonly RecipeItem[], servings: number): Meal {
  const components = items.filter((i) => i.grams > 0).map((i, n): MealComponent => ({
    id: `c${n}`, name: i.name, grams: Math.max(1, Math.round(i.grams / servings)), kcalPer100g: i.kcalPer100g, source: i.source, blsCode: i.blsCode, locked: false,
  }));
  const totalGrams = components.reduce((sum, c) => sum + c.grams, 0);
  return mealOf({ name, components, totalGrams, portion: "MEDIUM", baseline: { components, totalGrams }, editable: true, fallbackKcal: null, portionFactor: 1 });
}
/** Derselbe Wert, den das gespeicherte Gericht zeigt. */
export const portionKcal = (items: readonly RecipeItem[], servings: number): number => mealKcal(portionMeal("", items, servings));
