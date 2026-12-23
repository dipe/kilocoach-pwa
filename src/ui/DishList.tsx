// Reiter „Liste“: Favoriten antippen trägt sie für den gewählten Tag ein; alle anderen Gerichte stehen unter „Gericht hinzufügen“ (D-113).

import { type FormEvent, useState } from "react";
import { addDishToDay, deleteDish, deleteIntake, saveDish, setDishFavorite } from "../data/intake";
import { formatKcal } from "../domain/format";
import { splitDishes } from "../domain/intake";
import type { Dish } from "../domain/model";
import type { LogicalDate } from "../domain/time";
import { Dialog } from "./Dialog";
import { MealFields, useAction, useMealForm } from "./MealForm";
import type { Notice } from "./Snackbar";
import { TextField } from "./TextField";
import { hrefTo, tabParams, useRoute } from "./hooks";
import { Icon, OriginIcon, StarButton } from "./icons";

export function DishList({ dishes, date, onNotice }: { dishes: Dish[]; date: LogicalDate; onNotice: (n: Notice) => void }) {
  const [edit, setEdit] = useState<Dish | "new" | null>(null);
  const [query, setQuery] = useState<string | null>(null);
  const { run, error } = useAction();
  const { params } = useRoute();
  /** Zutaten-Seite eines Gerichts; „neu“ legt eines an. */
  const ingredients = (id: string, name = "") => hrefTo("mahlzeiten/zutaten", { ...tabParams(params), gericht: id, name });
  const { favorites, others } = splitDishes(dishes, query ?? "");

  const add = (dish: Dish) => run(async () => {
    const entry = await addDishToDay(dish.id, date);
    setQuery(null);
    onNotice({ text: "Hinzugefügt", undo: () => deleteIntake(entry.id) });
  });
  const row = (dish: Dish, editable: boolean) => (
    <li key={dish.id}>
      <button className="row" onClick={() => void add(dish)}>
        <OriginIcon kind={dish.origin} />
        <span className="grow">{dish.name}<small>{formatKcal(dish.kcal)}{dish.composition && " · mit Zutaten"}</small></span>
      </button>
      <StarButton name={dish.name} favorite={dish.favorite} onToggle={() => void setDishFavorite(dish, !dish.favorite)} />
      {editable && <button className="icon" aria-label={`${dish.name} bearbeiten`} onClick={() => (dish.composition ? location.assign(ingredients(dish.id)) : setEdit(dish))}><Icon name="edit" /></button>}
    </li>
  );

  return (
    <>
      <button className="primary full" onClick={() => setEdit("new")}>Neues Gericht</button>
      <div className="two gap">
        <button className="outlined" onClick={() => setQuery("")}>Gericht hinzufügen</button>
        <a className="button" href={hrefTo("mahlzeiten/rezept", tabParams(params))}>Rezept einfügen</a>
      </div>
      {error}
      {favorites.length === 0
        ? <p>Noch keine Favoriten. Tippe bei einem Gericht auf den Stern oder wähle es über „Gericht hinzufügen“.</p>
        : <ul className="card list">{favorites.map((d) => row(d, true))}</ul>}
      {query !== null && (
        <Dialog title="Gericht hinzufügen" onClose={() => setQuery(null)}>
          <TextField label="Gericht suchen" type="search" value={query} onChange={setQuery} />
          {others.length === 0 ? <p className="muted">Keine weiteren Gerichte</p> : <ul className="list pick">{others.map((d) => row(d, false))}</ul>}
          <div className="actions"><button onClick={() => setQuery(null)}>Schließen</button></div>
        </Dialog>
      )}
      {edit && <DishDialog dish={edit === "new" ? null : edit} ingredients={ingredients} onClose={() => setEdit(null)} />}
    </>
  );
}

interface DialogProps { dish: Dish | null; ingredients: (id: string, name?: string) => string; onClose: () => void }

function DishDialog({ dish, ingredients, onClose }: DialogProps) {
  const form = useMealForm(dish?.name, dish ? String(dish.kcal) : "");
  const [confirm, setConfirm] = useState(false);
  const { run, error } = useAction();
  const save = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const { errors } = await saveDish(form.name, form.kcalText, dish ? { id: dish.id } : {});
      if (errors) form.setErrors(errors);
      else onClose();
    });
  };

  if (dish && confirm) {
    return (
      <Dialog key="confirm" title="Gericht löschen?" onClose={() => setConfirm(false)}>
        <p>„{dish.name}“ wird aus der Liste entfernt. Bereits erfasste Einträge bleiben erhalten.</p>
        {error}
        <div className="actions">
          <button onClick={() => setConfirm(false)}>Abbrechen</button>
          <button className="danger" onClick={() => void run(async () => { await deleteDish(dish.id); onClose(); })}>Löschen</button>
        </div>
      </Dialog>
    );
  }
  return (
    <Dialog key="edit" title={dish ? "Gericht bearbeiten" : "Neues Gericht"} onClose={onClose}>
      <form onSubmit={save}>
        <MealFields form={form} />
        <div className="side-actions">
          {dish && <button type="button" className="danger" onClick={() => setConfirm(true)}>Löschen</button>}
          <a className="text-link" href={dish ? ingredients(dish.id) : ingredients("neu", form.name.trim())}>Mit Zutaten</a>
        </div>
        {error}
        <div className="actions">
          <button type="button" onClick={onClose}>Abbrechen</button>
          <button className="primary" type="submit">Speichern</button>
        </div>
      </form>
    </Dialog>
  );
}
