// Erlaubte Getränkemengen (D-78) und Klickzähler je Menge (D-101), portiert aus core-domain/intake.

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
