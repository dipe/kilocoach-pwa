// Lebensmittelsuche im Bundeslebensmittelschlüssel (BLS, D-59): Namen normalisieren, Kandidaten filtern und ordnen.
// Portiert aus core-domain/food (FoodNameNormalizer, FoodMatchRanker, FoodCatalog).

export interface FoodItem { code: string; name: string; kcalPer100g: number }
/** Eintrag mit vorbereiteten Suchwörtern. */
export interface IndexedFood extends FoodItem { words: string[]; normalized: string }

/** Höchstzahl der Treffer (D-106); bei genau so vielen zeigt die Oberfläche „Weitere Treffer“. */
export const SEARCH_LIMIT = 200;
/** BLS-Gruppen der Getränke: N = alkoholfrei, P = alkoholisch. */
const DRINK_GROUPS = "NP";
/** Säfte (Obst F, Gemüse G), Milch (M) und Pflanzendrinks (C, H) stehen im BLS bei ihren Rohstoffen. Es zählt der Anfang des Namens: „Birne in Fruchtsaft“ ist kein Getränk. */
const DRINK_NAME = /^(h )?\w*(saft|nektar|milch|drink|molke|kefir|getraenk|shake|trinkjoghurt)( |$)/;
const NO_DRINK = /^(kondens|dickmilch|sahnedick)/;

/** Getränke für den Katalog; mehr als im Original, das nur N und P durchsucht. */
export const isDrink = ({ code, normalized }: IndexedFood): boolean =>
  DRINK_GROUPS.includes(code[0] ?? " ") || ("FGMCH".includes(code[0] ?? " ") && DRINK_NAME.test(normalized) && !NO_DRINK.test(normalized));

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

/** Kürzere Suchwörter gelten nur als Wortanfang: „ei“ steckt sonst in jedem dritten Wort. */
const MIN_INNER_LENGTH = 3;
/** Erlaubte Tippfehler je Suchwort. */
const allowedTypos = (word: string): number => (word.length < 4 ? 0 : word.length < 8 ? 1 : 2);

/** Wie gut ein Suchwort zu einem Wort passt, 0 ist am besten; null = gar nicht. */
type WordCost = (query: string, word: string) => number | null;
const startCost: WordCost = (q, w) => (w.startsWith(q) ? 0 : null);
/** Das Ende eines zusammengesetzten Wortes nennt die Sache („Fruchtsaft|schorle“), die Mitte nur einen Bestandteil. */
const innerCost: WordCost = (q, w) => (w.startsWith(q) ? 0 : q.length < MIN_INNER_LENGTH ? null : w.endsWith(q) ? 1 : w.includes(q) ? 2 : null);
const typoCost: WordCost = (q, w) => {
  const inner = innerCost(q, w);
  if (inner !== null) return inner === 0 ? 0 : inner / 10;
  const allowed = allowedTypos(q);
  if (allowed === 0) return null;
  // „Kartofel“ meint eher „Kartoffel“ als „Kartoffelwurst“.
  const { whole, start } = typoDistance(q, w);
  if (whole <= allowed) return whole;
  const part = Math.min(start, typoDistance(reversed(q), reversed(w)).start);
  return part <= allowed ? part + 0.5 : null;
};
const reversed = (word: string) => [...word].reverse().join("");

/** Tippfehler zwischen Suchwort und ganzem Wort oder dessen ähnlichstem Anfang: ein Zeichen zu viel, zu wenig, falsch oder zwei vertauscht. */
function typoDistance(q: string, w: string): { whole: number; start: number } {
  let before: number[] = [];
  let row = Array.from({ length: w.length + 1 }, (_, j) => j);
  for (let i = 1; i <= q.length; i++) {
    const next = [i];
    for (let j = 1; j <= w.length; j++) {
      const swapped = i > 1 && j > 1 && q[i - 1] === w[j - 2] && q[i - 2] === w[j - 1] ? before[j - 2]! + 1 : Infinity;
      next.push(Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (q[i - 1] === w[j - 1] ? 0 : 1), swapped));
    }
    before = row;
    row = next;
  }
  return { whole: row.at(-1)!, start: Math.min(...row) };
}

/** Das BLS trennt manches, was man zusammenschreibt: „Hafer Flocken“, „Weizen Mehl“. */
const joinedAt = (words: readonly string[], i: number): string => words[i]! + (words[i + 1] ?? "");
const joinedCost = (q: string, words: readonly string[], i: number): number | null => (q.length > words[i]!.length && joinedAt(words, i).startsWith(q) ? 0 : null);

interface SearchOptions { limit?: number; only?: (food: IndexedFood) => boolean }

/**
 * Treffer, bei denen jedes Suchwort nach `cost` zu einem Wort passt. Rangfolge: beste Übereinstimmung, ganze Wörter vor Wortanfängen,
 * Treffer weit vorn, wenige Zusatzwörter, zubereitet vor roh, kurze Bezeichnung, Code.
 */
function ranked(foods: readonly IndexedFood[], q: readonly string[], cost: WordCost, { limit = SEARCH_LIMIT, only, join = false }: SearchOptions & { join?: boolean }): IndexedFood[] {
  // Viele Bezeichnungen teilen sich dieselben Wörter.
  const known = new Map<string, (number | null)[]>();
  const costsOf = (word: string) => {
    let costs = known.get(word);
    if (!costs) known.set(word, (costs = q.map((qw) => cost(qw, word))));
    return costs;
  };
  return foods
    .flatMap((food) => {
      if (only && !only(food)) return [];
      const { words } = food;
      const costs = words.map((w, i) => (join ? costsOf(w).map((c, k) => joinedCost(q[k]!, words, i) ?? c) : costsOf(w)));
      const best = q.map((_, i) => Math.min(...costs.map((c) => c[i] ?? Infinity)));
      if (best.includes(Infinity)) return [];
      return {
        food,
        rank: [
          best.reduce((a, b) => a + b, 0),
          -q.filter((qw) => words.some((w, i) => w === qw || (join && joinedAt(words, i) === qw))).length,
          costs.findIndex((c) => c.some((v, i) => v === best[i])),
          Math.max(0, words.filter(isContentWord).length - q.length),
          words.some((w) => PREPARED.some((p) => w.startsWith(p))) ? 0 : 1,
          food.normalized.length,
        ],
      };
    })
    .sort((a, b) => {
      const i = a.rank.findIndex((v, k) => v !== b.rank[k]);
      return i >= 0 ? a.rank[i]! - b.rank[i]! : a.food.code < b.food.code ? -1 : 1;
    })
    .slice(0, limit)
    .map((r) => r.food);
}

export interface FoodSearchResult { foods: IndexedFood[]; /** Nichts passt genau; die Treffer sind nur ähnlich geschrieben. */ similar: boolean }

/** Suche von Hand: Wortanfänge zuerst, dann Wortteile; nur ohne solche Treffer ähnliche Schreibweisen. Das Original kennt nur Wortanfänge. */
export function searchFood(foods: readonly IndexedFood[], query: string, options: SearchOptions = {}): FoodSearchResult {
  const q = wordsOf(normalizeFoodName(query));
  if (q.length === 0) return { foods: [], similar: false };
  const exact = ranked(foods, q, innerCost, { ...options, join: true });
  if (exact.length > 0) return { foods: exact, similar: false };
  const similar = ranked(foods, q, typoCost, options);
  return { foods: similar, similar: similar.length > 0 };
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

/**
 * Automatischer Abgleich für die KI-Schätzung (D-59), wie im Original nur mit Wortanfängen: Ein falscher Treffer ist schlimmer als keiner.
 * Der Suchbegriff darf nicht nur Beilage oder Teil eines anderen Lebensmittels sein.
 */
export function bestMatch(foods: readonly IndexedFood[], name: string): IndexedFood | null {
  return strictMatches(foods, name, 1)[0] ?? null;
}

/** Wie [bestMatch], aber alle Treffer in ihrer Rangfolge. */
export function strictMatches(foods: readonly IndexedFood[], name: string, limit = SEARCH_LIMIT): IndexedFood[] {
  const q = wordsOf(normalizeFoodName(name));
  return q.length === 0 ? [] : ranked(foods, q, startCost, { limit, only: (f) => isPlainMatch(q, f) });
}
