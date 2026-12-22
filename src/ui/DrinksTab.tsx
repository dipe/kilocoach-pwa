// Reiter „Getränke“: eine Karte je Favorit und je Getränk des Tages; jeder Mengen-Knopf speichert sofort (D-78, D-101, D-110).

import { useRef, useState } from "react";
import { changeDrink, setDrink } from "../data/drinks";
import { formatKcal } from "../domain/format";
import { type DrinkAmount, type DrinkRow, drinkRows, formatLiters, formatMl, matchesQuery, sumKcal } from "../domain/intake";
import type { DrinkType, IntakeEntry } from "../domain/model";
import type { LogicalDate } from "../domain/time";
import { Dialog } from "./Dialog";
import { TextField } from "./TextField";
import { hrefTo, useRoute } from "./hooks";
import { Icon } from "./icons";

/** Je Tag und Getränk die früheren Stände, neuester zuletzt. Ein Getränk mit (auch leerem) Verlauf behält seine Karte bei 0 l. */
type History = Record<string, DrinkAmount[]>;

/** Verlauf für „Rückgängig“; lebt nur, solange der Mahlzeiten-Tab offen ist. Schreibvorgänge laufen nacheinander. */
export function useDrinkHistory() {
  const [days, setDays] = useState<Record<LogicalDate, History>>({});
  const current = useRef(days);
  const queue = useRef<Promise<void>>(Promise.resolve());

  const of = (date: LogicalDate): History => current.current[date] ?? {};
  const update = (date: LogicalDate, typeId: string, steps: DrinkAmount[] | null) => {
    const { [typeId]: _, ...rest } = of(date);
    current.current = { ...current.current, [date]: steps ? { ...rest, [typeId]: steps } : rest };
    setDays(current.current);
  };
  const enqueue = (action: () => Promise<void>): Promise<void> => {
    const result = queue.current.then(action);
    queue.current = result.catch(() => {});
    return result;
  };

  return {
    of: (date: LogicalDate): History => days[date] ?? {},
    show: (date: LogicalDate, typeId: string) => update(date, typeId, of(date)[typeId] ?? []),
    /** `ml` addieren, null setzt zurück. */
    change: (date: LogicalDate, typeId: string, ml: number | null) => enqueue(async () => {
      const before = await changeDrink(date, typeId, ml);
      if (before) update(date, typeId, [...(of(date)[typeId] ?? []), before]);
    }),
    undo: (date: LogicalDate, typeId: string) => enqueue(async () => {
      const steps = of(date)[typeId] ?? [];
      const before = steps.at(-1);
      if (!before) return;
      await setDrink(date, typeId, before);
      update(date, typeId, steps.slice(0, -1));
    }),
    remove: (date: LogicalDate, typeId: string) => enqueue(async () => {
      await setDrink(date, typeId, { liters: 0, taps: {} });
      update(date, typeId, null);
    }),
  };
}

interface Props { date: LogicalDate; entries: IntakeEntry[]; types: DrinkType[]; history: ReturnType<typeof useDrinkHistory> }

export function DrinksTab({ date, entries, types, history }: Props) {
  const [query, setQuery] = useState<string | null>(null);
  const { params } = useRoute();
  const { rows, addable } = drinkRows(types, entries, [...types.filter((t) => t.favorite).map((t) => t.id), ...Object.keys(history.of(date))]);
  const shown = addable.filter((t) => matchesQuery(t, query ?? ""));

  return (
    <>
      <h2 className="sum">Getränke: {formatKcal(sumKcal(entries.filter((e) => e.source === "DRINK")))}</h2>
      {rows.length === 0 && (
        <p>{addable.length === 0
          ? "Es gibt noch keine Getränke. Lege sie unter „Getränke verwalten“ an."
          : "Noch keine Favoriten. Markiere Getränke unter „Getränke verwalten“ mit dem Stern oder füge eins hinzu."}</p>
      )}
      <DrinkCards date={date} rows={rows} history={history} />
      <button className="primary full" disabled={addable.length === 0} onClick={() => setQuery("")}>Getränk hinzufügen</button>
      <a className="button outlined full gap" href={hrefTo("mahlzeiten/getraenke", params)}>Getränke verwalten</a>
      {query !== null && (
        <Dialog title="Getränk hinzufügen" onClose={() => setQuery(null)}>
          <TextField label="Getränk suchen" type="search" value={query} onChange={setQuery} />
          <ul className="list pick">
            {shown.map((t) => (
              <li key={t.id}>
                <button className="row" onClick={() => { history.show(date, t.id); setQuery(null); }}>
                  <span className="grow">{t.name}<small>{t.kcalPerLiter} kcal/l</small></span>
                </button>
              </li>
            ))}
          </ul>
          <div className="actions"><button onClick={() => setQuery(null)}>Schließen</button></div>
        </Dialog>
      )}
    </>
  );
}

/** Karten mit den Mengen-Knöpfen; auch im Tagescheck. */
export function DrinkCards({ date, rows, history }: { date: LogicalDate; rows: DrinkRow[]; history: ReturnType<typeof useDrinkHistory> }) {
  const [failed, setFailed] = useState(false);
  const past = history.of(date);
  // Anders als bei Formularen zählt hier jeder Tipp, auch schnelle hintereinander.
  const run = (action: Promise<void>) => void action.then(() => setFailed(false), () => setFailed(true));
  return (
    <>
      {failed && <p className="error" role="alert">Das hat nicht geklappt. Bitte noch einmal versuchen.</p>}
      {rows.map((row) => (
        <DrinkCard key={row.typeId} row={row} canUndo={(past[row.typeId]?.length ?? 0) > 0}
          onChange={(ml) => run(history.change(date, row.typeId, ml))}
          onUndo={() => run(history.undo(date, row.typeId))}
          onDelete={() => run(history.remove(date, row.typeId))} />
      ))}
    </>
  );
}

interface CardProps { row: DrinkRow; canUndo: boolean; onChange: (ml: number | null) => void; onUndo: () => void; onDelete: () => void }

function DrinkCard({ row, canUndo, onChange, onUndo, onDelete }: CardProps) {
  return (
    <section className="card drink" aria-label={row.name}>
      <p className="head"><strong>{row.name}</strong><span>{formatLiters(row.liters)} l · {formatKcal(row.kcal)}</span></p>
      <div className="amounts">
        {row.amountsMl.map((ml) => {
          const taps = row.taps[ml] ?? 0;
          return (
            <button key={ml} className="amount" aria-label={`${formatMl(ml)} Liter${taps > 0 ? `, ${taps}-mal getippt` : ""}`} onClick={() => onChange(ml)}>
              + {formatMl(ml)} l{taps > 0 && ` ×${taps}`}
            </button>
          );
        })}
      </div>
      <div className="side-actions">
        <button disabled={row.liters <= 0} onClick={() => onChange(null)}>Zurücksetzen</button>
        <button disabled={!canUndo} onClick={onUndo}>Rückgängig</button>
        <button className="icon" aria-label={`${row.name} löschen`} onClick={onDelete}><Icon name="delete" /></button>
      </div>
    </section>
  );
}
