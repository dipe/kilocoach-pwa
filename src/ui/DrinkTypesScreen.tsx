// „Getränke verwalten“ (D-78, D-110): anlegen, bearbeiten, löschen, Favoriten. Name und kcal lassen sich aus dem BLS übernehmen (D-106).

import { type FormEvent, useState } from "react";
import { deleteDrinkType, saveDrinkType, setDrinkTypeFavorite } from "../data/drinks";
import {
  ALLOWED_ML, DEFAULT_ML, type DrinkTypeErrors, MAX_KCAL_PER_LITER, MAX_NAME_LENGTH, MIN_KCAL_PER_LITER, byName, formatMl,
} from "../domain/intake";
import { DRINK_GROUPS } from "../domain/food";
import type { DrinkType } from "../domain/model";
import { Dialog } from "./Dialog";
import { FoodSearch } from "./FoodDialog";
import { nameErrorText, useAction } from "./MealForm";
import { TextField } from "./TextField";
import { Icon, StarButton } from "./icons";

export function DrinkTypesScreen({ types }: { types: DrinkType[] }) {
  const [edit, setEdit] = useState<DrinkType | "new" | null>(null);
  return (
    <>
      <button className="primary full" onClick={() => setEdit("new")}>Neues Getränk</button>
      {types.length === 0 ? <p>Noch keine Getränke</p> : (
        <ul className="card list">
          {[...types].sort(byName).map((t) => (
            <li key={t.id}>
              <button className="row" onClick={() => setEdit(t)}>
                <span className="grow">{t.name}<small>{t.kcalPerLiter} kcal/l · {t.amountsMl.map(formatMl).join(" / ")} l</small></span>
              </button>
              <StarButton name={t.name} favorite={t.favorite} onToggle={() => void setDrinkTypeFavorite(t, !t.favorite)} />
              <button className="icon" aria-label={`${t.name} bearbeiten`} onClick={() => setEdit(t)}><Icon name="edit" /></button>
            </li>
          ))}
        </ul>
      )}
      {edit && <DrinkTypeDialog type={edit === "new" ? null : edit} onClose={() => setEdit(null)} />}
    </>
  );
}

function DrinkTypeDialog({ type, onClose }: { type: DrinkType | null; onClose: () => void }) {
  const [form, setForm] = useState({
    name: type?.name ?? "", kcalText: type ? String(type.kcalPerLiter) : "", amountsMl: new Set(type?.amountsMl ?? DEFAULT_ML), favorite: type?.favorite ?? true,
  });
  const [errors, setErrors] = useState<DrinkTypeErrors>({});
  const [confirm, setConfirm] = useState(false);
  const [catalog, setCatalog] = useState<string | null>(null);
  const { run, error } = useAction();
  const change = (changes: Partial<typeof form>) => {
    setForm({ ...form, ...changes });
    setErrors({});
  };
  const toggle = (ml: number) => {
    const amountsMl = new Set(form.amountsMl);
    if (!amountsMl.delete(ml)) amountsMl.add(ml);
    change({ amountsMl });
  };
  const save = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const result = await saveDrinkType(form, type?.id);
      if (result.errors) setErrors(result.errors);
      else onClose();
    });
  };

  if (type && confirm) {
    return (
      <Dialog key="confirm" title="Getränk löschen?" onClose={() => setConfirm(false)}>
        <p>„{type.name}“ wird aus der Liste entfernt. Bereits erfasste Einträge bleiben erhalten.</p>
        {error}
        <div className="actions">
          <button onClick={() => setConfirm(false)}>Abbrechen</button>
          <button className="danger" onClick={() => void run(async () => { await deleteDrinkType(type.id); onClose(); })}>Löschen</button>
        </div>
      </Dialog>
    );
  }
  if (catalog !== null) {
    return (
      <Dialog key="catalog" title="Getränk im Katalog suchen" onClose={() => setCatalog(null)}>
        <FoodSearch query={catalog} groups={DRINK_GROUPS} onQuery={setCatalog} onPick={(f) => {
          // Ein Liter Getränk zählt als 1000 g.
          change({ name: f.name.slice(0, MAX_NAME_LENGTH).trim(), kcalText: String(Math.round(f.kcalPer100g * 10)) });
          setCatalog(null);
        }} />
        <div className="actions"><button onClick={() => setCatalog(null)}>Zurück</button></div>
      </Dialog>
    );
  }
  return (
    <Dialog key="edit" title={type ? "Getränk bearbeiten" : "Neues Getränk"} onClose={onClose}>
      <form onSubmit={save}>
        <button type="button" className="outlined full" onClick={() => setCatalog(form.name)}>Aus Katalog suchen</button>
        <TextField label="Name" value={form.name} enterKeyHint="next" error={nameErrorText(errors.name, "Dieses Getränk existiert bereits")}
          onChange={(name) => change({ name })} />
        <TextField label="kcal pro Liter" value={form.kcalText} inputMode="numeric" enterKeyHint="done"
          error={errors.kcal && `Ganze Zahl von ${MIN_KCAL_PER_LITER} bis ${MAX_KCAL_PER_LITER}`} onChange={(kcalText) => change({ kcalText })} />
        <fieldset className="field">
          <legend>Mengen-Buttons (Liter)</legend>
          <div className="chips wrap">
            {ALLOWED_ML.map((ml) => (
              <label key={ml} className="chip"><input type="checkbox" checked={form.amountsMl.has(ml)} onChange={() => toggle(ml)} />{formatMl(ml)}</label>
            ))}
          </div>
          {errors.amounts && <p className="error" role="alert">Mindestens eine Menge wählen</p>}
        </fieldset>
        <label className="check"><input type="checkbox" checked={form.favorite} onChange={(e) => setForm({ ...form, favorite: e.target.checked })} />Favorit</label>
        <p className="muted">Eine Änderung der kcal pro Liter gilt nur für neu gespeicherte Getränke; bestehende Einträge behalten ihre kcal.</p>
        {error}
        <div className="actions">
          {type && <button type="button" className="danger first" onClick={() => setConfirm(true)}>Löschen</button>}
          <button type="button" onClick={onClose}>Abbrechen</button>
          <button className="primary" type="submit">Speichern</button>
        </div>
      </form>
    </Dialog>
  );
}
