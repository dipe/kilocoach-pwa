// Rezept aus eingefügtem Text: Die KI liest je Zeile Lebensmittel und Gramm, die App sucht dazu ähnliche BLS-Einträge, die KI wählt daraus.
// So kommen die Brennwerte aus dem BLS, auch wenn er das Lebensmittel anders nennt.
// Gibt es im Original nicht. Gerechnet wird mit dem ganzen Rezept, gespeichert wird ein Gericht für eine Portion.

import { type Food, type Meal, mealKcal, mealOf } from "./composition";
import { firstObject, isObject, numberOf, textOf } from "./estimate";
import type { IndexedFood } from "./food";
import { foodCandidates } from "./foodCandidates";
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
const NOTE = /\s*\[(?:[\d.]+ g, )?[\d.]+ kcal(?:, geschätzt)?\]\s*$/;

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
  const added = items.filter((i) => i.line === null).map(itemLine);
  return [...body, ...added, "", totalLine(itemsKcal(items), servings && { kcal: portionKcal(items, servings), servings })].join("\n");
}

/** Zutat ohne Zeile im Rezept. Das Gewicht steht vorn, damit es beim Wiedereinfügen erhalten bleibt. */
const itemLine = (i: Food & { grams: number }): string =>
  `* ${i.grams} g ${i.name} [${formatKcal(Math.round(kcalFor(i.grams, i.kcalPer100g)))}${i.source === "AI" ? ", geschätzt" : ""}]`;
const portionsOf = (n: number): string => `${n} ${n === 1 ? "Portion" : "Portionen"}`;
const totalLine = (total: number, portion: { kcal: number; servings: number } | null | 0): string =>
  `${TOTAL_PREFIX} gesamt ${formatKcal(total)}${portion ? `, pro Portion ${formatKcal(portion.kcal)} (${portionsOf(portion.servings)})` : ""}`;

/** Zutatenliste eines Gerichts für `servings` Portionen, wieder einfügbar. `kcal` ist der Wert einer Portion und kann von Hand eingetragen sein. */
export const dishText = (name: string, components: readonly MealComponent[], kcal: number, servings: number): string => [
  name, `Zutaten für ${portionsOf(servings)}:`,
  ...components.filter((c) => c.grams > 0).map((c) => itemLine({ ...c, grams: c.grams * servings })),
  "", totalLine(kcal * servings, { kcal, servings }),
].join("\n");

// ---- KI ----

export const recipePrompt = (lines: readonly string[]): string => `Unten steht ein Rezept mit nummerierten Zeilen. Ordne jeder Zutat Lebensmittel und Gewicht zu.
Regeln:
- "servings": Zahl der Portionen oder Personen, wenn sie im Text steht, sonst null. "name": Name des Gerichts, wenn er im Text steht, sonst "".
- "items": jede Zutat mit der Nummer ihrer Zeile ("line"). Nennt eine Zeile mehrere Zutaten, gib jede einzeln an. Bei Alternativen ("oder") nimm die erste. Zubereitungsschritte, Überschriften und Angaben ohne Zutat lässt du weg.
- "names": ein bis drei Bezeichnungen des Lebensmittels, die beste zuerst, wie im Bundeslebensmittelschlüssel und ohne Marken und Größen, z. B. ["Karotte roh"], ["Rind Gulasch roh"], ["Speisezwiebel roh"], ["Gemüsepaprika rot roh"], ["Bleichsellerie roh", "Staudensellerie roh"], ["Tomate Konserve"].
- Dort heißen Nudeln "Teigwaren eifrei roh" (Spaghetti, Penne) oder "Eierteigwaren roh", Sahne "Schlagsahne mind. 30 % Fett", Zucker "Zucker weiß", Rohrzucker "Zucker braun", Milch "Milch fettarm" oder "Vollmilch", Mehl "Weizen Mehl Type 405", Eier "Hühnerei roh". Steht nur "Öl" da, nimm "Rapsöl".
- Nenne den Zustand, in dem die Zutat abgewogen wird: rohes Fleisch und Gemüse sowie trockene Nudeln, Reis, Couscous, Hülsenfrüchte und Getreide sind "roh", Trockenobst und Gewürze "getrocknet", Ware aus Dose oder Glas "Konserve".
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

/** Zu jeder Zutat die BLS-Einträge, aus denen die KI wählen darf. */
export const candidatesOf = ({ items }: ParsedRecipe, lines: readonly string[], foods: readonly IndexedFood[]): IndexedFood[][] =>
  items.map((i) => foodCandidates(foods, i.names, lines[i.line]!));

export const choicePrompt = ({ items }: ParsedRecipe, lines: readonly string[], candidates: readonly IndexedFood[][]): string => `Unten stehen Zutaten eines Rezepts, jeweils mit Einträgen aus einer Nährwerttabelle. Wähle zu jeder Zutat den Eintrag, der dasselbe Lebensmittel im selben Zustand beschreibt.
Regeln:
- Es zählt der Zustand beim Abwiegen: Rohes bleibt roh. Trockene Ware (Nudeln, Reis, Hülsenfrüchte, Couscous) heißt in der Tabelle "roh" oder "reif", nicht "gekocht". Ware aus Dose oder Glas heißt "Konserve"; fehlt sie, nimm "gekocht".
- Flüssiges ist kein Pulver: Fertige Brühe ist nicht Brühwürfel oder Pulver, Instantbrühe schon.
- Namen dürfen abweichen, wenn dasselbe gemeint ist: Staudensellerie = Bleichsellerie, Paprikaschote = Gemüsepaprika, Eiweiß = Eiklar, Rohrzucker = Zucker braun.
- Sorte, Teilstück oder Fettgehalt dürfen abweichen, wenn nichts Genaueres da ist und der Brennwert ähnlich ist. Ohne nähere Angabe nimm die schlichteste, gebräuchlichste Sorte.
- Ist kein Eintrag dasselbe oder ein sehr ähnliches Lebensmittel, antworte mit null, z. B. bei Kreuzkümmel oder Fischsoße: Ein falscher Eintrag ist schlimmer als keiner. Zucker, Salz, Butter, Senf und Ähnliches haben immer einen passenden Eintrag.
Antworte ausschließlich mit JSON in dieser Form, mit einem Wert je Zutat: {"1": "G543100", "2": null}

${items.map((item, i) => [
    `Zutat ${i + 1}: ${lines[item.line]!.replace(/^[\s*•–-]+/, "").trim()} → ${item.names.join(" / ")}`,
    ...candidates[i]!.map((f) => `${f.code} ${f.name}, ${formatWhole(f.kcalPer100g)} kcal`),
  ].join("\n")).join("\n\n")}`;

/** Gewählter Eintrag je Zutat. Codes, die nicht zur Auswahl standen, zählen nicht; null, wenn die Antwort gar keine Auswahl enthält. */
export function parseChoices(text: string, candidates: readonly IndexedFood[][]): (IndexedFood | null)[] | null {
  const obj = firstObject(text);
  if (!obj || !candidates.some((_, i) => String(i + 1) in obj)) return null;
  return candidates.map((own, i) => own.find((f) => f.code === obj[String(i + 1)]) ?? null);
}

/** Fängt grobe Verwechslungen wie Brühpulver statt Brühe ab. Enger geht es nicht: Auch der Richtwert der KI liegt oft daneben. */
const isFarOff = (a: number, b: number) => Math.abs(a - b) > 40 && Math.max(a, b) > 4 * Math.min(a, b);

/** `choices` ist die Auswahl je Zutat; ohne passenden Eintrag gilt der Brennwert der KI. */
export const recipeOf = (parsed: ParsedRecipe, lines: string[], choices: readonly (IndexedFood | null)[]): Recipe => ({
  name: parsed.name, servings: parsed.servings, lines,
  items: parsed.items.map(({ line, grams, names, kcalPer100g }, i) => {
    const food = choices[i];
    const own: Food = food && !isFarOff(food.kcalPer100g, kcalPer100g)
      ? { name: food.name, kcalPer100g: food.kcalPer100g, source: "BLS", blsCode: food.code }
      : { name: names[0]!, kcalPer100g, source: "AI", blsCode: null };
    return { id: `r${i}`, line, grams, ...own };
  }),
});

/** Nicht leere Zeilen, zu denen es keine Zutat gibt: Überschriften, Zubereitung oder etwas, das die KI übersehen hat. */
export const unusedLines = ({ lines, items }: Recipe): string[] => lines.filter((l, i) => l.trim() && !items.some((x) => x.line === i));

// ---- Rechnen ----

export const isServings = (n: number): boolean => Number.isInteger(n) && n >= 1 && n <= MAX_SERVINGS;
/** Eingabe der Portionen; null, wenn ungültig. */
export function parseServings(text: string): number | null {
  const n = /^\d+$/.test(text.trim()) ? Number(text) : NaN;
  return isServings(n) ? n : null;
}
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
