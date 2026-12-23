// Verpackte Produkte per Barcode (D-60): Antwort von Open Food Facts auswerten, Produktkarte mit Menge und berechneten kcal.
// Portiert aus integration-openfoodfacts (OpenFoodFactsLookup, OffDtos) und feature-intake/barcode (ProductCard).

import { parseDecimalDe } from "./format";
import { MAX_NAME_LENGTH, validateIntake } from "./intake";

export const MAX_KCAL_PER_100G = 900;
export const MAX_GRAMS = 2000;
/** Gramm, wenn das Produkt weder Portion noch Packung nennt. */
const DEFAULT_GRAMS = 100;
const KJ_PER_KCAL = 4.184;

export interface Product { name: string; kcalPer100g: number; servingGrams: number | null; packageGrams: number | null }
export type ProductResult =
  | { kind: "FOUND"; product: Product }
  /** Produkt bekannt, aber ohne Energieangabe; der Name kann leer sein. */
  | { kind: "NO_KCAL"; name: string }
  | { kind: "NOT_FOUND" }
  /** Keine Verbindung oder Zeitüberschreitung. */
  | { kind: "NETWORK" }
  /** Der Dienst antwortet mit einem Fehler oder unbrauchbar. */
  | { kind: "UNAVAILABLE" };

/** kcal für `grams` eines Lebensmittels, ungerundet. */
export const kcalFor = (grams: number, kcalPer100g: number): number => (grams * kcalPer100g) / 100;

/** Barcode-Nummer ohne Leerzeichen; null, wenn sie nicht aus 8 bis 14 Ziffern besteht. */
export function parseBarcode(text: string): string | null {
  const code = text.replace(/\s/g, "");
  return /^\d{8,14}$/.test(code) ? code : null;
}

const objectOf = (v: unknown): Record<string, unknown> => (typeof v === "object" && v !== null ? (v as Record<string, unknown>) : {});
const textOf = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
/** Zahl oder erste Zahl eines Textes wie „15“ oder „1,5 g“, sonst null. */
function numberOf(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(/^\s*(\d+(?:[.,]\d+)?)/.exec(v)?.[1]?.replace(",", ".") ?? NaN) : NaN;
  return Number.isFinite(n) ? n : null;
}
const energyOf = (v: unknown): number | null => {
  const n = numberOf(v);
  return n !== null && n >= 0 ? n : null;
};
function gramsOf(v: unknown): number | null {
  const n = Math.round(numberOf(v) ?? 0);
  return n > 0 ? n : null;
}

/** Wertet die Antwort der Open-Food-Facts-API v2 aus. */
export function parseProduct(json: unknown): ProductResult {
  if (typeof json !== "object" || json === null) return { kind: "UNAVAILABLE" };
  const { status, product } = json as Record<string, unknown>;
  if (String(status).trim() === "0" || typeof product !== "object" || product === null) return { kind: "NOT_FOUND" };
  const p = objectOf(product);
  const nutriments = objectOf(p.nutriments);
  const name = textOf(p.product_name_de) || textOf(p.product_name);
  const kj = energyOf(nutriments.energy_100g);
  const kcalPer100g = energyOf(nutriments["energy-kcal_100g"]) ?? (kj === null ? null : kj / KJ_PER_KCAL);
  if (kcalPer100g === null) return { kind: "NO_KCAL", name };
  return { kind: "FOUND", product: { name, kcalPer100g, servingGrams: gramsOf(p.serving_quantity), packageGrams: gramsOf(p.product_quantity) } };
}

/** Eingaben der Produktkarte als Text. */
export interface ProductCard { name: string; kcalText: string; gramsText: string }

/** Vorbelegte Karte: Portion, sonst Packung, sonst 100 g. Zu lange Namen werden gekürzt, sonst ließe sich nicht speichern. */
export function cardOf(result: Extract<ProductResult, { kind: "FOUND" | "NO_KCAL" }>): ProductCard {
  const found = result.kind === "FOUND" ? result.product : null;
  const name = found?.name ?? (result.kind === "NO_KCAL" ? result.name : "");
  return {
    name: name.slice(0, MAX_NAME_LENGTH).trim(),
    kcalText: found ? String(Math.round(found.kcalPer100g * 10) / 10).replace(".", ",") : "",
    gramsText: String(found?.servingGrams ?? found?.packageGrams ?? DEFAULT_GRAMS),
  };
}

export interface CardValues { kcalPer100g: number | null; grams: number | null; kcal: number | null; canSave: boolean }

/** Abgeleitete Werte; null, wenn die Eingabe ungültig ist. Zum Speichern gelten dieselben Regeln wie beim manuellen Eintrag. */
export function cardValues({ name, kcalText, gramsText }: ProductCard): CardValues {
  const perHundred = parseDecimalDe(kcalText);
  const kcalPer100g = perHundred !== null && perHundred >= 0 && perHundred <= MAX_KCAL_PER_100G ? perHundred : null;
  const g = /^\s*\d{1,5}\s*$/.test(gramsText) ? Number(gramsText) : 0;
  const grams = g >= 1 && g <= MAX_GRAMS ? g : null;
  const kcal = grams !== null && kcalPer100g !== null ? Math.round(kcalFor(grams, kcalPer100g)) : null;
  return { kcalPer100g, grams, kcal, canSave: kcal !== null && validateIntake(name, String(kcal)).input !== null };
}
