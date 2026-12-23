// Lebensmittel wählen: Suche im BLS oder eigener Wert, beim Hinzufügen dazu die Menge. Portiert aus photo/edit/FoodSearchSheet.

import { type FormEvent, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { loadFoods } from "../data/foodCatalog";
import type { Food } from "../domain/composition";
import { type FoodItem, type FoodSearchResult, type IndexedFood, SEARCH_LIMIT, searchFood } from "../domain/food";
import { MAX_GRAMS, MAX_KCAL_PER_100G, kcalFor } from "../domain/product";
import { Dialog } from "./Dialog";
import { TextField } from "./TextField";

/** kcal/100 g ohne unnötige Nachkommastelle. */
export const formatPer100g = (value: number): string => `${String(Math.round(value * 10) / 10).replace(".", ",")} kcal/100 g`;
const inRange = (text: string, min: number, max: number): number | null => {
  const n = /^\d{1,4}$/.test(text.trim()) ? Number(text) : -1;
  return n >= min && n <= max ? n : null;
};

/** Suchfeld mit Trefferliste; `only` schränkt die Lebensmittel ein. */
export function FoodSearch({ query, only, onQuery, onPick }: { query: string; only?: (f: IndexedFood) => boolean; onQuery: (q: string) => void; onPick: (f: FoodItem) => void }) {
  const [foods, setFoods] = useState<IndexedFood[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let open = true;
    loadFoods().then((f) => open && setFoods(f), () => open && setFailed(true));
    return () => { open = false; };
  }, []);
  // Tippen bleibt flüssig, auch wenn viele Treffer gezeichnet werden.
  const shown = useDeferredValue(query);
  const { foods: results, similar } = useMemo((): FoodSearchResult => (foods ? searchFood(foods, shown, only ? { only } : {}) : { foods: [], similar: false }), [foods, shown, only]);
  return (
    <>
      <TextField label="Suche im BLS" type="search" value={query} enterKeyHint="search" onChange={onQuery} />
      {failed && <p className="error" role="alert">Die Lebensmittel konnten nicht geladen werden. Schließe das Fenster und versuche es noch einmal.</p>}
      {foods && results.length === 0 && shown.trim() !== "" && <p className="muted">Keine Treffer</p>}
      {similar && <p className="muted">Kein genauer Treffer. Ähnlich geschrieben:</p>}
      {results.length > 0 && (
        <ul className="list pick foods">
          {results.map((f) => (
            <li key={f.code}>
              <button type="button" className="row" onClick={() => onPick(f)}><span className="grow">{f.name}<small>{formatPer100g(f.kcalPer100g)}</small></span></button>
            </li>
          ))}
          {results.length >= SEARCH_LIMIT && <li className="muted">Weitere Treffer – Suchbegriff verfeinern</li>}
        </ul>
      )}
    </>
  );
}

interface Props {
  /** Name der Zutat, die ein anderes Lebensmittel bekommt; ohne Angabe kommt eine neue dazu. */
  current?: string;
  onChange: (food: Food | { kcalPer100g: number }) => void;
  onAdd: (food: Food, grams: number) => void;
  onClose: () => void;
}

export function FoodDialog({ current, onChange, onAdd, onClose }: Props) {
  const adding = current === undefined;
  const [query, setQuery] = useState(current ?? "");
  const [chosen, setChosen] = useState<Food | null>(null);
  const [gramsText, setGramsText] = useState("");
  const [ownText, setOwnText] = useState("");
  const gramsRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (chosen) gramsRef.current?.focus();
  }, [chosen]);
  const grams = inRange(gramsText, 1, MAX_GRAMS);
  const own = inRange(ownText, 0, MAX_KCAL_PER_100G);
  const name = query.trim();

  const pick = (f: FoodItem) => {
    const food: Food = { name: f.name, kcalPer100g: f.kcalPer100g, source: "BLS", blsCode: f.code };
    if (adding) setChosen(food);
    else onChange(food);
  };
  const applyOwn = () => {
    if (own === null) return;
    if (adding) setChosen({ name, kcalPer100g: own, source: "USER", blsCode: null });
    else onChange({ kcalPer100g: own });
  };
  const add = (e: FormEvent) => {
    e.preventDefault();
    if (chosen && grams !== null) onAdd(chosen, grams);
  };

  if (chosen) {
    return (
      <Dialog key="amount" title="Zutat hinzufügen" onClose={onClose}>
        <form onSubmit={add}>
          <p><strong>{chosen.name}</strong><br /><span className="muted">{formatPer100g(chosen.kcalPer100g)}</span></p>
          <TextField label={`Wie viel Gramm? (1 bis ${MAX_GRAMS})`} value={gramsText} inputMode="numeric" enterKeyHint="done" inputRef={gramsRef} onChange={setGramsText} />
          <p className="preview" aria-live="polite">{grams !== null && `= ${Math.round(kcalFor(grams, chosen.kcalPer100g))} kcal`}</p>
          <div className="actions">
            <button type="button" onClick={() => setChosen(null)}>Zurück</button>
            <button className="primary" type="submit" disabled={grams === null}>Hinzufügen</button>
          </div>
        </form>
      </Dialog>
    );
  }
  return (
    <Dialog key="search" title={adding ? "Zutat hinzufügen" : "Lebensmittel wählen"} onClose={onClose}>
      <FoodSearch query={query} onQuery={setQuery} onPick={pick} />
      <form className="own" onSubmit={(e) => { e.preventDefault(); applyOwn(); }}>
        <TextField label={`Eigener Wert kcal/100 g (0 bis ${MAX_KCAL_PER_100G})`} value={ownText} inputMode="numeric" enterKeyHint="done" onChange={setOwnText} />
        {adding && own !== null && name === "" && <p className="muted">Gib oben im Suchfeld den Namen der Zutat ein.</p>}
        <div className="actions">
          <button type="button" onClick={onClose}>Abbrechen</button>
          <button className="outlined" type="submit" disabled={own === null || (adding && name === "")}>Übernehmen</button>
        </div>
      </form>
    </Dialog>
  );
}
