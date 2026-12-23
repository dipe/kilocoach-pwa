// BLS-Einträge, die eine Rezeptzutat meinen könnten. Die Auswahl trifft danach die KI: Der BLS sagt „Gemüsepaprika“, „Bleichsellerie“
// oder „Schwein Bauch (wie gewachsen)“, wo Rezepte „Paprikaschote“, „Staudensellerie“ oder „Schweinebauch“ schreiben.
// Verglichen werden Folgen von drei Buchstaben; so stören weder Zusammensetzung noch Mehrzahl. Gibt es im Original nicht.

import { type IndexedFood, normalizeFoodName } from "./food";

/** Zustände stehen bei vielen Lebensmitteln und dürfen die Suche nicht bestimmen („Reis trocken“ ist kein Wein). */
const STATES = new Set(("roh frisch frische frischer getrocknet getrocknete getrockneter trocken gekocht gegart zubereitet gemahlen gemahlener gerieben "
  + "tiefgefroren tiefgekuehlt konserve abgetropft pulver").split(" "));
const STATE_WEIGHT = 0.3;
/** Abzug je Wortteil, der nur im BLS-Namen steht: bevorzugt schlichte Bezeichnungen. */
const EXTRA_PENALTY = 0.08;
const PER_NAME = 10;
const PER_LINE = 5;

/** X und Y sind fertige Gerichte und Beilagen. Als Zutat taugen davon nur schlichte Brühen. */
const isIngredient = ({ code, words }: IndexedFood): boolean => !/^[XY]/.test(code) || (words.length === 1 && words[0]!.endsWith("bruehe"));

/** Folgen von drei Buchstaben, mit Wortanfang und -ende. */
const partsOf = (word: string): string[] => Array.from({ length: word.length }, (_, i) => ` ${word} `.slice(i, i + 3));
/** Das Lebensmittel selbst steht vorn oder hinter einem Schrägstrich: „Zucker“ meint eher „Zucker weiß“ als „Zuckermais“. */
const headPart = (word: string): string => `=${word}`;
const headsOf = (name: string): string[] => name.split("/").map((t) => headPart(normalizeFoodName(t).split(" ")[0]!));

/** Was hinter „mit“, „ohne“ oder „für“ steht, ist nicht das Lebensmittel („Kaffee mit Zucker“). */
function foodParts({ name, words }: IndexedFood): string[] {
  const end = words.findIndex((w) => ["mit", "ohne", "fuer"].includes(w));
  return [...new Set([...(end < 0 ? words : words.slice(0, end)).flatMap(partsOf), ...headsOf(name)])];
}

interface Index { foods: IndexedFood[]; /** Wortteil → Nummern der Einträge */ byPart: Map<string, number[]>; /** Summe der Gewichte je Eintrag */ total: number[] }
const indexes = new WeakMap<readonly IndexedFood[], Index>();
/** Seltene Wortteile zählen mehr. */
const weight = (index: Index, part: string): number => Math.log(1 + index.foods.length / (index.byPart.get(part)?.length ?? 1));

function indexOf(all: readonly IndexedFood[]): Index {
  const known = indexes.get(all);
  if (known) return known;
  const index: Index = { foods: all.filter(isIngredient), byPart: new Map(), total: [] };
  const parts = index.foods.map(foodParts);
  parts.forEach((own, n) => own.forEach((p) => {
    const list = index.byPart.get(p);
    if (list) list.push(n);
    else index.byPart.set(p, [n]);
  }));
  index.total = index.foods.map((f) => [...new Set(f.words.flatMap(partsOf))].reduce((sum, p) => sum + weight(index, p), 0));
  indexes.set(all, index);
  return index;
}

function similar(index: Index, text: string, limit: number): IndexedFood[] {
  const factors = new Map<string, number>();
  for (const word of normalizeFoodName(text).split(" ")) {
    const factor = STATES.has(word) ? STATE_WEIGHT : 1;
    for (const p of [...partsOf(word), headPart(word)]) factors.set(p, Math.max(factor, factors.get(p) ?? 0));
  }
  const hits = new Map<number, number>();
  for (const [part, factor] of factors) {
    for (const n of index.byPart.get(part) ?? []) hits.set(n, (hits.get(n) ?? 0) + factor * weight(index, part));
  }
  return [...hits]
    .map(([n, hit]) => ({ food: index.foods[n]!, score: hit - EXTRA_PENALTY * index.total[n]! }))
    .sort((a, b) => b.score - a.score || a.food.normalized.length - b.food.normalized.length || (a.food.code < b.food.code ? -1 : 1))
    .slice(0, limit)
    .map((r) => r.food);
}

/** Ähnlich benannte Einträge zu den Bezeichnungen der KI und zur Zeile des Rezepts, ohne Doppelte. */
export function foodCandidates(foods: readonly IndexedFood[], names: readonly string[], line: string): IndexedFood[] {
  const index = indexOf(foods);
  return [...new Set([...names.flatMap((n) => similar(index, n, PER_NAME)), ...similar(index, line, PER_LINE)])];
}
