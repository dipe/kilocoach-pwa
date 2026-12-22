// „Typen verwalten“ (D-113): Aktivitätstypen mit Name und MET anlegen, bearbeiten und löschen.

import { type FormEvent, useState } from "react";
import { deleteActivityType, saveActivityType } from "../data/activity";
import { type ActivityTypeErrors, MET_MAX, MET_MIN } from "../domain/activity";
import type { ActivityType } from "../domain/model";
import { Dialog } from "./Dialog";
import { nameErrorText, useAction } from "./MealForm";
import { TextField } from "./TextField";

const metText = (met: number | null) => (met === null ? "" : String(met).replace(".", ","));

export function ActivityTypesScreen({ types }: { types: ActivityType[] }) {
  const [edit, setEdit] = useState<ActivityType | "new" | null>(null);
  return (
    <>
      <button className="primary full" onClick={() => setEdit("new")}>Neuer Typ</button>
      {types.length > 0 && (
        <ul className="card list">
          {types.map((t) => (
            <li key={t.id}>
              <button className="row" onClick={() => setEdit(t)}><span className="grow">{t.name}<small>MET {metText(t.met) || "–"}</small></span></button>
            </li>
          ))}
        </ul>
      )}
      {edit && <ActivityTypeDialog type={edit === "new" ? null : edit} onClose={() => setEdit(null)} />}
    </>
  );
}

export function ActivityTypeDialog({ type, onClose }: { type: ActivityType | null; onClose: () => void }) {
  const [name, setName] = useState(type?.name ?? "");
  const [met, setMet] = useState(metText(type?.met ?? null));
  const [errors, setErrors] = useState<ActivityTypeErrors>({});
  const [inUse, setInUse] = useState(false);
  const { run, error } = useAction();
  const metError = errors.met && (errors.met === "REQUIRED" ? "Bitte einen Wert eingeben"
    : errors.met === "INVALID" ? "Bitte eine Zahl eingeben" : `Zwischen ${MET_MIN} und ${MET_MAX}`);
  const save = (e: FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const result = await saveActivityType(name, met, type?.id);
      if (result.errors) setErrors(result.errors);
      else onClose();
    });
  };
  const remove = () => run(async () => {
    if (await deleteActivityType(type!.id)) onClose();
    else setInUse(true);
  });
  return (
    <Dialog title={type ? "Typ bearbeiten" : "Neuer Typ"} onClose={onClose}>
      <form onSubmit={save}>
        <TextField label="Name" value={name} enterKeyHint="next" error={nameErrorText(errors.name, "Diesen Namen gibt es schon")}
          onChange={(t) => { setName(t); setErrors(errors.met ? { met: errors.met } : {}); }} />
        <p className="muted">Ermittle für deine Sportart in der passenden Intensität das metabolische Äquivalent (MET) und trage es hier ein.
          Die App berechnet daraus mit deinem Profil und der Dauer den Kalorienverbrauch.</p>
        <TextField label="MET" value={met} inputMode="decimal" enterKeyHint="done" error={metError}
          onChange={(t) => { setMet(t); setErrors(errors.name ? { name: errors.name } : {}); }} />
        {inUse && <p className="error" role="alert">Dieser Typ wird noch von Einträgen verwendet und kann nicht gelöscht werden.</p>}
        {error}
        <div className="actions">
          {type && <button type="button" className="danger first" onClick={() => void remove()}>Löschen</button>}
          <button type="button" onClick={onClose}>Abbrechen</button>
          <button className="primary" type="submit">Speichern</button>
        </div>
      </form>
    </Dialog>
  );
}
