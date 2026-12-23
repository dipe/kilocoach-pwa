// Nährwerttabelle (BLS) laden. Die Datei gehört zur App und liegt im Offline-Speicher; gelesen wird sie erst bei der ersten Suche.

import { type IndexedFood, parseFoodTable } from "../domain/food";

let loading: Promise<IndexedFood[]> | null = null;

/** Lädt einmal; nach einem Fehler versucht es der nächste Aufruf erneut. */
export function loadFoods(): Promise<IndexedFood[]> {
  loading ??= (async () => {
    const response = await fetch(`${import.meta.env.BASE_URL}bls_4_0.tsv`);
    if (!response.ok) throw new Error("Nährwerttabelle nicht erreichbar");
    return parseFoodTable(await response.text());
  })().catch((e: unknown) => {
    loading = null;
    throw e;
  });
  return loading;
}
