// KI-Schätzung einer Mahlzeit aus einem Foto (D-56, D-59): Prompt, Antwort auswerten, Zutaten mit dem BLS abgleichen.
// Portiert aus ai-estimation (MealPrompt, EstimateJsonParser, ImagePreparer.scaledSize) und core-domain/meal (ResolveComponents, fromEstimate).

import { type Meal, mealOf } from "./composition";
import { type IndexedFood, bestMatch } from "./food";
import { MAX_NAME_LENGTH } from "./intake";
import type { MealComponent } from "./model";
import { MAX_GRAMS, MAX_KCAL_PER_100G, kcalFor } from "./product";

export const MEAL_PROMPT = `Du siehst ein Foto einer Mahlzeit oder eines Getränks. Bestimme die Mahlzeit und zerlege sie in ihre Bestandteile. Schätze für jeden Bestandteil das Gewicht in Gramm und den Brennwert in kcal pro 100 g.
Regeln:
- Verwende einfache deutsche Bezeichnungen wie in einer Nährwerttabelle, mit Zubereitungszustand, z. B. "Spaghetti, gekocht" oder "Hähnchenbrust, gebraten".
- Nutze nach Möglichkeit die Bezeichnungen des Bundeslebensmittelschlüssels, z. B. "Teigwaren gekocht" (statt Spaghetti/Nudeln), "Hafer Flocken", "Speisequark Magerstufe", "Joghurt mild 3,5 % Fett", "Roggenvollkornbrot", "Tomatensoße".
- Führe versteckte Fette und Soßen als eigene Bestandteile auf, wenn sie wahrscheinlich enthalten sind, z. B. Öl, Butter, Dressing, Mayonnaise.
- Schätze die Menge anhand von Teller, Besteck, Glas oder Verpackung im Bild.
- Bei Getränken ist das Gewicht die Menge in ml (1 ml = 1 g).
- Nenne höchstens 15 Bestandteile.
- Ist keine Mahlzeit zu erkennen, gib "components" als leere Liste zurück.
Antworte ausschließlich mit JSON, ohne Erklärung und ohne Markdown, genau in dieser Form:
{"name": "Spaghetti Bolognese", "components": [{"name": "Spaghetti, gekocht", "grams": 250, "kcalPer100g": 150}]}`;

const MAX_COMPONENTS = 15;
const MAX_COMPONENT_NAME = 60;
const MAX_TOTAL_GRAMS = 3000;
const MAX_TOTAL_KCAL = 5000;

export interface EstimatedComponent { name: string; grams: number; kcalPer100g: number }
/** Entweder `components` oder, ohne Bestandteile, nur eine Gesamtzahl. */
export interface MealEstimate { name: string; components: EstimatedComponent[]; fallbackKcal: number | null }

type Json = Record<string, unknown>;
export const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
export const textOf = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
/** Zahl oder Text mit Zahl und Einheit („250 g“, „1,5“). */
export function numberOf(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(/-?\d+(?:[.,]\d+)?/.exec(v)?.[0].replace(",", ".") ?? NaN) : NaN;
  return Number.isFinite(n) ? n : null;
}

/** Wertet den Antworttext aus, auch in Markdown-Zäunen oder mit Text drumherum; null, wenn nichts Brauchbares darin steht. */
export function parseEstimate(text: string): MealEstimate | null {
  const obj = firstObject(text);
  const name = textOf(obj?.name);
  if (!obj || !name) return null;
  const components = (Array.isArray(obj.components) ? obj.components : []).map(componentOf).filter((c) => c !== null).slice(0, MAX_COMPONENTS);
  const plausible = (kcal: number) => kcal >= 1 && kcal <= MAX_TOTAL_KCAL;
  if (components.length > 0) {
    const kcal = Math.round(components.reduce((sum, c) => sum + kcalFor(c.grams, c.kcalPer100g), 0));
    const grams = components.reduce((sum, c) => sum + c.grams, 0);
    return grams <= MAX_TOTAL_GRAMS && plausible(kcal) ? { name, components, fallbackKcal: null } : null;
  }
  const kcal = numberOf(obj.kcal);
  return kcal !== null && plausible(Math.round(kcal)) ? { name, components: [], fallbackKcal: Math.round(kcal) } : null;
}

function componentOf(v: unknown): EstimatedComponent | null {
  if (!isObject(v)) return null;
  const name = textOf(v.name);
  const rawGrams = numberOf(v.grams);
  const kcalPer100g = numberOf(v.kcalPer100g);
  if (!name || name.length > MAX_COMPONENT_NAME || rawGrams === null || kcalPer100g === null) return null;
  const grams = Math.round(rawGrams);
  return grams >= 1 && grams <= MAX_GRAMS && kcalPer100g >= 0 && kcalPer100g <= MAX_KCAL_PER_100G ? { name, grams, kcalPer100g } : null;
}

/** Erstes lesbares JSON-Objekt im Text. */
export function firstObject(text: string): Json | null {
  for (let start = text.indexOf("{"); start >= 0; start = text.indexOf("{", start + 1)) {
    const end = matchingBrace(text, start);
    if (end < 0) continue;
    try {
      const parsed: unknown = JSON.parse(text.slice(start, end + 1));
      if (isObject(parsed)) return parsed;
    } catch {
      // Kein JSON: bei der nächsten Klammer weitersuchen.
    }
  }
  return null;
}

/** Zugehörige schließende Klammer; Klammern in Zeichenketten zählen nicht. */
function matchingBrace(text: string, start: number): number {
  let depth = 0;
  let inString = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      if (c === "\\") i++;
      else if (c === '"') inString = false;
    } else if (c === '"') inString = true;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return i;
  }
  return -1;
}

/** Vorschlag zum Bearbeiten: Ein BLS-Treffer ersetzt den Brennwert der KI, Name und Gramm bleiben. */
export function mealFromEstimate(estimate: MealEstimate, foods: readonly IndexedFood[]): Meal {
  const components = estimate.components.map((c, i): MealComponent => {
    const match = bestMatch(foods, c.name);
    return {
      id: `c${i}`, name: c.name, grams: c.grams, locked: false,
      ...(match ? { kcalPer100g: match.kcalPer100g, source: "BLS", blsCode: match.code } : { kcalPer100g: c.kcalPer100g, source: "AI", blsCode: null }),
    };
  });
  const totalGrams = components.reduce((sum, c) => sum + c.grams, 0);
  return mealOf({
    name: estimate.name.slice(0, MAX_NAME_LENGTH).trim(), components, totalGrams, portion: "MEDIUM", baseline: { components, totalGrams },
    editable: components.length > 0, fallbackKcal: components.length > 0 ? null : estimate.fallbackKcal, portionFactor: 1,
  });
}

/** Längste Kante höchstens `max`; kleinere Bilder bleiben. */
export function scaledSize(width: number, height: number, max = 1024): { width: number; height: number } {
  const factor = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * factor)), height: Math.max(1, Math.round(height * factor)) };
}
