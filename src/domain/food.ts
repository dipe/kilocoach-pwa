// Lebensmittelsuche im Bundeslebensmittelschlüssel (BLS, D-59): Namen normalisieren, Kandidaten filtern und ordnen.
// Portiert aus core-domain/food (FoodNameNormalizer, FoodMatchRanker, FoodCatalog).

export interface FoodItem { code: string; name: string; kcalPer100g: number }
/** Eintrag mit vorbereiteten Suchwörtern. */
export interface IndexedFood extends FoodItem { words: string[]; normalized: string }

/** Höchstzahl der Treffer (D-106); bei genau so vielen zeigt die Oberfläche „Weitere Treffer“. */
export const SEARCH_LIMIT = 200;
/** BLS-Gruppen der Getränke: N = alkoholfrei, P = alkoholisch. */
export const DRINK_GROUPS = "NP";

/** Kleinschreibung, Umlaute aufgelöst, alles außer Buchstaben und Ziffern wird zu einem Leerzeichen. */
export const normalizeFoodName = (text: string): string =>
  text.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/[^\p{L}\p{Nd}]+/gu, " ").trim();
const wordsOf = (normalized: string): string[] => (normalized === "" ? [] : normalized.split(" "));

export function indexFood(item: FoodItem): IndexedFood {
  const normalized = normalizeFoodName(item.name);
  return { ...item, normalized, words: wordsOf(normalized) };
}

/** Liest die Tabelle „code, name, kcal“ (Tabulatoren, eine Kopfzeile). */
export function parseFoodTable(tsv: string): IndexedFood[] {
  return tsv.split("\n").slice(1).filter((line) => line.trim() !== "").map((line) => {
    const [code, name, kcal] = line.split("\t");
    const kcalPer100g = Number(kcal);
    if (!code || !name || !kcal || !Number.isFinite(kcalPer100g)) throw new Error("Unlesbare Nährwerttabelle");
    return indexFood({ code, name, kcalPer100g });
  });
}

/** Zubereitet vor roh: Roh gegen gekocht ist der größte Fehler (Faktor 2 bis 3). */
const PREPARED = ["gekocht", "gegart", "gebraten", "zubereitet"];
/** Zahlen und Kürzel („30“, „i“, „tr“) zählen nicht als Zusatzwörter. */
const isContentWord = (word: string) => word.length > 2 && !/^\p{Nd}+$/u.test(word);

/**
 * Treffer, bei denen jedes Suchwort am Anfang eines Wortes steht. Rangfolge: ganze Wörter vor Wortanfängen, Treffer weit vorn,
 * wenige Zusatzwörter, zubereitet vor roh, kurze Bezeichnung, Code. `groups` beschränkt auf BLS-Gruppen (erster Buchstabe des Codes),
 * `strict` lässt Treffer weg, bei denen der Suchbegriff nur Beilage oder Teil eines anderen Lebensmittels ist.
 */
export function searchFood(foods: readonly IndexedFood[], query: string, { limit = SEARCH_LIMIT, groups, strict = false }: { limit?: number; groups?: string; strict?: boolean } = {}): IndexedFood[] {
  const q = wordsOf(normalizeFoodName(query));
  if (q.length === 0) return [];
  const starts = (word: string) => q.some((qw) => word.startsWith(qw));
  return foods
    .filter((f) => (!groups || groups.includes(f.code[0] ?? " ")) && q.every((qw) => f.words.some((w) => w.startsWith(qw))) && (!strict || isPlainMatch(q, f)))
    .map((food) => ({
      food,
      rank: [
        -q.filter((qw) => food.words.includes(qw)).length,
        food.words.findIndex(starts),
        Math.max(0, food.words.filter(isContentWord).length - q.length),
        food.words.some((w) => PREPARED.some((p) => w.startsWith(p))) ? 0 : 1,
        food.normalized.length,
      ],
    }))
    .sort((a, b) => {
      const i = a.rank.findIndex((v, k) => v !== b.rank[k]);
      return i >= 0 ? a.rank[i]! - b.rank[i]! : a.food.code < b.food.code ? -1 : 1;
    })
    .slice(0, limit)
    .map((r) => r.food);
}

/** Steht der Suchbegriff erst hinter einem dieser Wörter, ist er nur Beilage („Vollkornbrot mit Quark“). */
const CONNECTORS = ["mit", "in", "auf", "und"];
/** Ab so vielen Restbuchstaben gilt ein längeres Wort als anderes Lebensmittel („Vollmilch|pulver“). */
const MAX_COMPOUND_REST = 6;

function isPlainMatch(q: readonly string[], { name, words }: IndexedFood): boolean {
  const connector = words.findIndex((w) => CONNECTORS.includes(w));
  if (connector >= 0 && q.every((qw) => words.findIndex((w) => w.startsWith(qw)) > connector)) return false;
  if (q.some((qw) => !words.some((w) => w.startsWith(qw) && w.length - qw.length < MAX_COMPOUND_REST))) return false;
  // Bei „Haferflocken-Nussplätzchen“ müssen alle Teile zur Suche passen.
  return name.split(/[\s,;()/]+/).filter((token) => token.includes("-")).every((token) => {
    const hits = wordsOf(normalizeFoodName(token)).map((part) => q.some((qw) => part.startsWith(qw)));
    return hits.every(Boolean) || !hits.some(Boolean);
  });
}

/** Automatischer Abgleich für die KI-Schätzung (D-59): Ein falscher Treffer ist schlimmer als keiner. */
export const bestMatch = (foods: readonly IndexedFood[], name: string): IndexedFood | null => searchFood(foods, name, { limit: 1, strict: true })[0] ?? null;
