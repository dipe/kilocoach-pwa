// Aktivitäten-Tab: Tag wählen, Aktivität (Typ und Minuten) oder Tagesschritte eintragen, Liste mit abgeleiteten kcal, Typen verwalten.

import { useLiveQuery } from "dexie-react-hooks";
import { type FormEvent, useState } from "react";
import { addActivity, deleteActivity, editActivity, lastDuration, restoreActivity, setActivityCounts, setSteps } from "../data/activity";
import { db, loadSettings } from "../data/db";
import {
  type ActivityRow, DURATION_MAX, DURATION_MIN, STEPS_MAX, STEPS_PER_MINUTE,
  activityRows, isManualSteps, isSyncedSteps, parseDuration, parseSteps, stepsToMinutes, walkingType,
} from "../domain/activity";
import { computeDaySummaries, entryNetKcal } from "../domain/balance";
import { formatKcal, formatWhole } from "../domain/format";
import { type IntakeError, byName } from "../domain/intake";
import { type ActivityEntry, type ActivityType, DEFAULT_SETTINGS, type Profile } from "../domain/model";
import { ActivityTypeDialog, ActivityTypesScreen } from "./ActivityTypesScreen";
import { DayNavigator } from "./DayNavigator";
import { Dialog } from "./Dialog";
import { useAction } from "./MealForm";
import { type Notice, Snackbar } from "./Snackbar";
import { TextField } from "./TextField";
import { hrefTo, useRoute, useSelectedDay } from "./hooks";

type Open =
  | { kind: "pick" }
  | { kind: "entry"; type: ActivityType | undefined; entry: ActivityEntry | null; minutes: number }
  | { kind: "steps"; entry: ActivityEntry | undefined }
  | { kind: "type"; type: ActivityType };

/** `manageTypes` zeigt die Typenverwaltung; der Tag bleibt dabei erhalten. */
export function ActivitiesScreen({ profile, manageTypes }: { profile: Profile; manageTypes: boolean }) {
  const day = useSelectedDay();
  const { params } = useRoute();
  const [open, setOpen] = useState<Open | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const date = day?.date;
  const data = useLiveQuery(async () => date && {
    date,
    entries: await db.activities.where("logicalDate").equals(date).toArray(),
    types: (await db.activityTypes.toArray()).sort(byName),
    weights: await db.weights.toArray(),
    periods: await db.settingsPeriods.toArray(),
    settings: (await loadSettings()) ?? DEFAULT_SETTINGS,
  }, [date]);
  const { run, error } = useAction();
  if (!day || !date || !data) return null;
  if (manageTypes) return <ActivityTypesScreen types={data.types} />;

  const { types, settings } = data;
  // Beim Tageswechsel liefert die Abfrage kurz noch den vorigen Tag.
  const entries = data.date === date ? data.entries : [];
  // Der Grundumsatz folgt dem Trendgewicht des gewählten Tages.
  const bmr = computeDaySummaries(
    { profile, weights: data.weights, intake: [], activities: [], activityTypes: [], settings, periods: data.periods }, date, date, day.today,
  )[0]?.bmr ?? null;
  const { rows, sumKcal } = activityRows(entries, types, bmr);
  const walking = walkingType(types);
  const close = () => setOpen(null);
  const pick = (type: ActivityType) => run(async () => setOpen({ kind: "entry", type, entry: null, minutes: await lastDuration(type.id) }));
  const edit = (row: ActivityRow) => setOpen(isManualSteps(row.entry)
    ? { kind: "steps", entry: row.entry }
    : { kind: "entry", type: row.type, entry: row.entry, minutes: row.entry.durationMin });
  const remove = async (entry: ActivityEntry) => {
    await deleteActivity(entry.id);
    setNotice({ text: "Eintrag gelöscht", undo: () => restoreActivity(entry) });
    close();
  };

  return (
    <>
      <DayNavigator {...day} checkLink />
      <button className="primary full" onClick={() => setOpen({ kind: "pick" })}>Aktivität hinzufügen</button>
      {walking && (
        <button className="outlined full gap" onClick={() => setOpen({ kind: "steps", entry: entries.find(isManualSteps) })}>Schritte eintragen</button>
      )}
      <a className="button outlined full gap" href={hrefTo("aktivitaeten/typen", params)}>Typen verwalten</a>
      {sumKcal !== null && <h2 className="sum">Summe: {formatKcal(sumKcal)}</h2>}
      {error}
      {rows.length === 0 ? <p>Noch keine Aktivität erfasst</p> : (
        <ul className="card list activities">{rows.map((row) => <Row key={row.entry.id} row={row} onEdit={() => edit(row)} />)}</ul>
      )}
      {open?.kind === "pick" && (
        <Dialog title="Typ wählen" onClose={close}>
          {types.length === 0 ? <p>Lege zuerst unter „Typen verwalten“ einen Typ an.</p> : (
            <ul className="list pick">
              {types.map((t) => <li key={t.id}><button className="row" onClick={() => void pick(t)}><span className="grow">{t.name}</span></button></li>)}
            </ul>
          )}
          <div className="actions"><button onClick={close}>Abbrechen</button></div>
        </Dialog>
      )}
      {open?.kind === "entry" && open.type && open.type.met === null && (
        <Dialog key="blocked" title={open.type.name} onClose={close}>
          <p>Bitte zuerst den MET-Wert festlegen</p>
          <div className="actions">
            {open.entry && <button className="danger first" onClick={() => void run(() => remove(open.entry!))}>Löschen</button>}
            <button onClick={close}>Abbrechen</button>
            <button className="primary" onClick={() => setOpen({ kind: "type", type: open.type! })}>Typ bearbeiten</button>
          </div>
        </Dialog>
      )}
      {open?.kind === "entry" && open.type?.met !== null && (
        <NumberDialog title={open.entry ? `${open.type?.name ?? UNKNOWN_TYPE} bearbeiten` : open.type?.name ?? UNKNOWN_TYPE}
          label="Dauer (Minuten)" initial={String(open.minutes)} isEdit={open.entry !== null}
          check={(text) => {
            const minutes = parseDuration(text);
            if (typeof minutes === "string") return { error: errorText(minutes, DURATION_MIN, DURATION_MAX) };
            return { preview: bmr === null ? undefined : `≈ ${formatKcal(Math.round(entryNetKcal(open.type, minutes, bmr)))}` };
          }}
          onSave={async (text) => {
            const minutes = parseDuration(text) as number;
            if (open.entry) await editActivity(open.entry.id, minutes);
            else await addActivity(date, open.type!.id, minutes);
          }}
          {...(open.entry && { onDelete: () => remove(open.entry!) })} onClose={close} />
      )}
      {open?.kind === "steps" && walking && (walking.met === null ? (
        <Dialog key="blocked" title="Schritte" onClose={close}>
          <p>Bitte zuerst den MET-Wert für „{walking.name}“ festlegen</p>
          <div className="actions">
            <button onClick={close}>Abbrechen</button>
            <button className="primary" onClick={() => setOpen({ kind: "type", type: walking })}>Typ bearbeiten</button>
          </div>
        </Dialog>
      ) : (
        <NumberDialog title="Schritte des Tages" label="Schritte" initial={open.entry?.steps ? String(open.entry.steps) : ""} isEdit={open.entry !== undefined}
          hint={`Die ersten ${formatWhole(settings.stepBaseline)} Schritte stecken schon im Basisfaktor. Darüber zählen ${STEPS_PER_MINUTE} Schritte als 1 Minute „${walking.name}“.`}
          check={(text) => {
            const steps = parseSteps(text);
            if (typeof steps === "string") return { error: errorText(steps, 1, STEPS_MAX) };
            const minutes = stepsToMinutes(steps, settings.stepBaseline);
            if (minutes < 1) return { error: `Bis ${formatWhole(settings.stepBaseline)} Schritte gibt es nichts einzutragen` };
            return { preview: `${minutes} min${bmr === null ? "" : ` ≈ ${formatKcal(Math.round(entryNetKcal(walking, minutes, bmr)))}`}` };
          }}
          onSave={(text) => setSteps(date, parseSteps(text) as number)}
          {...(open.entry && { onDelete: () => remove(open.entry!) })} onClose={close} />
      ))}
      {open?.kind === "type" && <ActivityTypeDialog type={open.type} onClose={close} />}
      <Snackbar notice={notice} onClose={() => setNotice(null)} />
    </>
  );
}

export const UNKNOWN_TYPE = "Unbekannter Typ";

function errorText(error: IntakeError, min: number, max: number): string {
  if (error === "REQUIRED") return "Bitte einen Wert eingeben";
  return error === "INVALID" ? "Nur ganze Zahlen" : `Zwischen ${min} und ${formatWhole(max)}`;
}

function Row({ row: { entry, type, kcal, possiblyDouble }, onEdit }: { row: ActivityRow; onEdit: () => void }) {
  const synced = isSyncedSteps(entry);
  const name = `${type?.name ?? UNKNOWN_TYPE}${synced || isManualSteps(entry) ? " (Schritte)" : ""}`;
  const details = [
    entry.steps != null && `${formatWhole(entry.steps)} ${entry.steps === 1 ? "Schritt" : "Schritte"}`,
    !(synced && entry.steps != null) && `${entry.durationMin} min`,
    entry.distanceKm != null && `${String(entry.distanceKm).replace(".", ",")} km`,
    entry.source === "MANUAL" ? "Manuell" : "Health Connect",
  ].filter(Boolean).join(" · ");
  const content = (
    <>
      <span className="grow">{name}<small>{details}</small>{possiblyDouble && <small className="double">möglicherweise doppelt</small>}</span>
      {kcal !== null && <span className="value">{formatKcal(kcal)}</span>}
    </>
  );
  return (
    <li>
      {synced ? (
        <>
          <span className="row">{content}</span>
          <label className="counts">Zählt mit<input type="checkbox" checked={!entry.excluded} onChange={(e) => void setActivityCounts(entry.id, e.target.checked)} /></label>
        </>
      ) : <button className="row" onClick={onEdit}>{content}</button>}
    </li>
  );
}

interface NumberDialogProps {
  title: string;
  label: string;
  hint?: string;
  initial: string;
  isEdit: boolean;
  /** Fehlertext oder Vorschau zur aktuellen Eingabe; der Fehler erscheint erst beim Speichern. */
  check: (text: string) => { error?: string; preview?: string | undefined };
  onSave: (text: string) => Promise<void>;
  onDelete?: () => Promise<void>;
  onClose: () => void;
}

function NumberDialog({ title, label, hint, initial, isEdit, check, onSave, onDelete, onClose }: NumberDialogProps) {
  const [text, setText] = useState(initial);
  const [submitted, setSubmitted] = useState(false);
  const { run, error: failure } = useAction();
  const { error, preview } = check(text);
  const save = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (error) return;
    void run(async () => {
      await onSave(text);
      onClose();
    });
  };
  return (
    <Dialog title={title} onClose={onClose}>
      <form onSubmit={save}>
        {hint && <p className="muted">{hint}</p>}
        <TextField label={label} value={text} inputMode="numeric" enterKeyHint="done" error={submitted ? error : undefined}
          onChange={(t) => { setText(t); setSubmitted(false); }} />
        <p className="preview" aria-live="polite">{preview}</p>
        {failure}
        <div className="actions">
          {onDelete && <button type="button" className="danger first" onClick={() => void run(onDelete)}>Löschen</button>}
          <button type="button" onClick={onClose}>Abbrechen</button>
          <button className="primary" type="submit">{isEdit ? "Speichern" : "Hinzufügen"}</button>
        </div>
      </form>
    </Dialog>
  );
}
