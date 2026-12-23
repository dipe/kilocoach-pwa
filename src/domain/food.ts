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
 * wenige Zusatzwörter, zubereitet vor roh, kurze Bezeichnung, Code. `groups` beschränkt auf BLS-Gruppen (erster Buchstabe des Codes).
 */
export function searchFood(foods: readonly IndexedFood[], query: string, { limit = SEARCH_LIMIT, groups }: { limit?: number; groups?: string } = {}): IndexedFood[] {
  const q = wordsOf(normalizeFoodName(query));
  if (q.length === 0) return [];
  const starts = (word: string) => q.some((qw) => word.startsWith(qw));
  return foods
    .filter((f) => (!groups || groups.includes(f.code[0] ?? " ")) && q.every((qw) => f.words.some((w) => w.startsWith(qw))))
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
