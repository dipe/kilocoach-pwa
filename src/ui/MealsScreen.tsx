// Mahlzeiten-Tab: Tag wählen, dann „Manuell“ (mit Tagesliste), „Liste“ (Gerichte) oder „Getränke“. Foto, Barcode und Zutaten-Editor folgen in Phase 6.

import { useLiveQuery } from "dexie-react-hooks";
import { type FormEvent, useRef, useState } from "react";
import { db, loadSettings } from "../data/db";
import { addManualIntake, deleteIntake, editIntake, repeatIntake, restoreIntake, saveDish } from "../data/intake";
import { formatKcal } from "../domain/format";
import { originOf, sumKcal, validateIntake } from "../domain/intake";
import type { DishOrigin, IntakeEntry } from "../domain/model";
import type { LogicalDate } from "../domain/time";
import { DayNavigator } from "./DayNavigator";
import { Dialog } from "./Dialog";
import { DishList } from "./DishList";
import { DrinksTab, useDrinkHistory } from "./DrinksTab";
import { DrinkTypesScreen } from "./DrinkTypesScreen";
import { MealFields, useAction, useMealForm } from "./MealForm";
import { type Notice, Snackbar } from "./Snackbar";
import { useToday } from "./hooks";
import { Icon, OriginIcon } from "./icons";

const MODES = ["Manuell", "Liste", "Getränke"] as const;

/** `manageDrinks` zeigt die Getränkeverwaltung; Tag und Reiter bleiben dabei erhalten. */
export function MealsScreen({ manageDrinks }: { manageDrinks: boolean }) {
  const today = useToday();
  const [mode, setMode] = useState<(typeof MODES)[number]>("Manuell");
  // null = heute, wandert mit dem Tageswechsel mit.
  const [selected, setSelected] = useState<LogicalDate | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const drinks = useDrinkHistory();

  const startDate = useLiveQuery(async () => (await loadSettings())?.startDate ?? null);
  const min = startDate && startDate <= today ? startDate : null;
  let date = selected && selected < today ? selected : today;
  if (min && date < min) date = min;

  const data = useLiveQuery(async () => ({
    date,
    entries: await db.intake.where("logicalDate").equals(date).sortBy("timestamp"),
    dishes: await db.dishes.toArray(),
    drinkTypes: await db.drinkTypes.toArray(),
  }), [date]);
  if (startDate === undefined || !data) return null;
  if (manageDrinks) return <DrinkTypesScreen types={data.drinkTypes} />;
  // Beim Tageswechsel liefert die Abfrage kurz noch den vorigen Tag.
  const entries = data.date === date ? data.entries : [];

  return (
    <>
      <DayNavigator date={date} min={min} today={today} onChange={(d) => setSelected(d === today ? null : d)} />
      <div className="segments" role="group" aria-label="Art der Erfassung">
        {MODES.map((m) => <button key={m} aria-pressed={m === mode} onClick={() => setMode(m)}>{m}</button>)}
      </div>
      {mode === "Manuell" && (
        <ManualTab date={date} entries={entries} dishOrigins={new Map(data.dishes.map((d) => [d.id, d.origin]))} onNotice={setNotice} />
      )}
      {mode === "Liste" && <DishList dishes={data.dishes} date={date} onNotice={setNotice} />}
      {mode === "Getränke" && <DrinksTab date={date} entries={entries} types={data.drinkTypes} history={drinks} />}
      <Snackbar notice={notice} onClose={() => setNotice(null)} />
    </>
  );
}

interface ManualProps { date: LogicalDate; entries: IntakeEntry[]; dishOrigins: ReadonlyMap<string, DishOrigin>; onNotice: (n: Notice) => void }

function ManualTab({ date, entries, dishOrigins, onNotice }: ManualProps) {
  const form = useMealForm();
  const nameRef = useRef<HTMLInputElement>(null);
  const { run, error } = useAction();
  const [edit, setEdit] = useState<IntakeEntry | null>(null);
  const [repeat, setRepeat] = useState<IntakeEntry | null>(null);

  const add = (e: FormEvent) => {
    e.preventDefault();
    const { input, errors } = validateIntake(form.name, form.kcalText);
    if (!input) return form.setErrors(errors);
    void run(async () => {
      // Sofort leeren: Eine schnelle nächste Eingabe darf nicht verloren gehen.
      form.set("", "");
      nameRef.current?.focus();
      try {
        await addManualIntake(date, input.name, input.kcal);
      } catch (cause) {
        form.set(form.name, form.kcalText);
        throw cause;
      }
    });
  };

  return (
    <>
      <form onSubmit={add}>
        <MealFields form={form} nameRef={nameRef} />
        {error}
        <button className="primary full" type="submit">Hinzufügen</button>
      </form>
      <h2 className="sum">Tagessumme: {formatKcal(sumKcal(entries))}</h2>
      {entries.length === 0 ? <p>Noch nichts erfasst</p> : (
        <ul className="card list">
          {entries.map((e) => (
            <li key={e.id}>
              <button className="row" onClick={() => setEdit(e)}>
                <OriginIcon kind={originOf(e, dishOrigins)} />
                <span className="grow">{e.name}{e.composition && <small>mit Zutaten</small>}</span>
                <span className="value">{formatKcal(e.kcal)}</span>
              </button>
              {e.source === "DRINK" ? <span className="icon" /> : (
                <button className="icon" aria-label={`${e.name} noch einmal hinzufügen`} onClick={() => setRepeat(e)}><Icon name="add" /></button>
              )}
            </li>
          ))}
        </ul>
      )}
      {edit && <EntryDialog entry={edit} onClose={() => setEdit(null)} onNotice={onNotice} />}
      {repeat && <RepeatDialog entry={repeat} onClose={() => setRepeat(null)} />}
    </>
  );
}

function EntryDialog({ entry, onClose, onNotice }: { entry: IntakeEntry; onClose: () => void; onNotice: (n: Notice) => void }) {
  const [dishResult, setDishResult] = useState<"added" | "duplicate" | null>(null);
  const form = useMealForm(entry.name, String(entry.kcal), () => setDishResult(null));
  const { run, error } = useAction();
  // Einträge aus der Gerichteliste und Getränke gehören nicht (noch einmal) in die Liste.
  const canAddToDishes = entry.source !== "DISH" && entry.source !== "DRINK";

  const save = (e: FormEvent) => {
    e.preventDefault();
    const { input, errors } = validateIntake(form.name, form.kcalText);
    if (!input) return form.setErrors(errors);
    void run(async () => {
      await editIntake(entry.id, input.name, input.kcal);
      onClose();
    });
  };
  const remove = () => run(async () => {
    await deleteIntake(entry.id);
    onNotice({ text: "Eintrag gelöscht", undo: () => restoreIntake(entry) });
    onClose();
  });
  const addToDishes = () => run(async () => {
    const { errors } = await saveDish(form.name, form.kcalText, { from: entry });
    if (errors?.name === "DUPLICATE") {
      form.setErrors(errors.kcal ? { kcal: errors.kcal } : {});
      setDishResult("duplicate");
    } else {
      form.setErrors(errors ?? {});
      setDishResult(errors ? null : "added");
    }
  });

  return (
    <Dialog title="Eintrag bearbeiten" onClose={onClose}>
      <form onSubmit={save}>
        <MealFields form={form} />
        {entry.composition && <p className="muted">Die Zutaten bleiben gespeichert, lassen sich hier aber noch nicht bearbeiten.</p>}
        <div className="side-actions">
          <button type="button" className="danger" onClick={() => void remove()}>Löschen</button>
          {canAddToDishes && <button type="button" disabled={dishResult !== null} onClick={() => void addToDishes()}>Zur Gerichteliste</button>}
        </div>
        {dishResult === "added" && <p role="status">Zur Gerichteliste hinzugefügt</p>}
        {dishResult === "duplicate" && <p className="error" role="alert">Gibt es schon in der Gerichteliste</p>}
        {error}
        <div className="actions">
          <button type="button" onClick={onClose}>Abbrechen</button>
          <button className="primary" type="submit">Speichern</button>
        </div>
      </form>
    </Dialog>
  );
}

function RepeatDialog({ entry, onClose }: { entry: IntakeEntry; onClose: () => void }) {
  const form = useMealForm(entry.name, String(entry.kcal));
  const { run, error } = useAction();
  const add = (e: FormEvent) => {
    e.preventDefault();
    const { input, errors } = validateIntake(form.name, form.kcalText);
    if (!input) return form.setErrors(errors);
    void run(async () => {
      await repeatIntake(entry, input.name, input.kcal);
      onClose();
    });
  };
  return (
    <Dialog title="Noch einmal" onClose={onClose}>
      <form onSubmit={add}>
        <MealFields form={form} />
        {error}
        <div className="actions">
          <button type="button" onClick={onClose}>Abbrechen</button>
          <button className="primary" type="submit">Hinzufügen</button>
        </div>
      </form>
    </Dialog>
  );
}
