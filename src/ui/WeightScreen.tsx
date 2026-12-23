// Gewicht-Tab: Trend, Veränderung pro Woche, Diagramm, Prognose, erfassen, bearbeiten, löschen mit „Rückgängig“.

import { useLiveQuery } from "dexie-react-hooks";
import { type FormEvent, useId, useState } from "react";
import { db, loadSettings } from "../data/db";
import { loadForecast } from "../data/forecast";
import { addWeight, canDeleteWeight, deleteWeight, editWeight, restoreWeight } from "../data/weight";
import { type ForecastState, forecastLines } from "../domain/forecast";
import { formatDate, formatKg, formatOneDecimal, formatWeeklyChange, parseDecimalDe } from "../domain/format";
import type { WeightMeasurement } from "../domain/model";
import type { LogicalDate } from "../domain/time";
import {
  type WeightError, WEIGHT_MAX_KG, WEIGHT_MIN_KG, kgError, trendAt, trendSeries, weeklyChangeKg, weightDateError,
} from "../domain/weight";
import { Dialog } from "./Dialog";
import { NumberField } from "./NumberField";
import { type Notice, Snackbar } from "./Snackbar";
import { WeightChart } from "./WeightChart";
import { hrefTo, useToday } from "./hooks";
import { Icon } from "./icons";

export function WeightScreen() {
  const today = useToday();
  const [edit, setEdit] = useState<WeightMeasurement | "new" | null>(null);
  const [confirm, setConfirm] = useState<WeightMeasurement | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const data = useLiveQuery(async () => {
    const settings = await loadSettings();
    return {
      weights: await db.weights.toArray(),
      startDate: settings?.startDate ?? null,
      targetKg: settings?.targetWeightKg ?? null,
      forecast: await loadForecast(today),
    };
  }, [today]);

  if (!data) return null;
  const { weights, startDate, targetKg, forecast } = data;
  const trend = trendAt(today, trendSeries(weights));
  const rows = [...weights].sort((a, b) => (a.logicalDate + a.timestamp < b.logicalDate + b.timestamp ? 1 : -1));

  return (
    <>
      <p className="big">Trend {trend === null ? "–" : formatKg(trend)}</p>
      <p className="sub muted">{formatWeeklyChange(weeklyChangeKg(today, weights))}</p>
      {weights.length > 0 && <WeightChart weights={weights} today={today} targetKg={targetKg} />}
      {weights.length > 0 && <ForecastCard state={forecast} />}
      <button className="primary full" onClick={() => setEdit("new")}>Gewicht erfassen</button>
      {rows.length === 0 ? <p>Noch keine Messung.</p> : (
        <ul className="card list">
          {rows.map((m) => (
            <li key={m.id}>
              <span className="grow">{formatDate(m.logicalDate)}</span>
              <strong>{formatKg(m.kg)}</strong>
              <span className="icons">
                <button className="icon" aria-label={`Messung vom ${formatDate(m.logicalDate)} bearbeiten`} onClick={() => setEdit(m)}>
                  <Icon name="edit" />
                </button>
                {canDeleteWeight(m, startDate) && (
                  <button className="icon" aria-label={`Messung vom ${formatDate(m.logicalDate)} löschen`} onClick={() => setConfirm(m)}>
                    <Icon name="delete" />
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      {edit && <EditDialog measurement={edit === "new" ? null : edit} startDate={startDate} today={today} onClose={() => setEdit(null)} />}
      {confirm && <DeleteDialog measurement={confirm} onClose={() => setConfirm(null)}
        onDeleted={(m) => setNotice({ text: "Messung gelöscht", undo: () => restoreWeight(m) })} />}
      <Snackbar notice={notice} onClose={() => setNotice(null)} />
    </>
  );
}

function ForecastCard({ state }: { state: ForecastState }) {
  if (state.kind === "NO_MEASUREMENT") return null;
  return (
    <section className="card stack">
      <h2>Prognose</h2>
      {state.kind === "NO_TARGET"
        ? <p><a href={hrefTo("mehr/zielmarke")}>Zielgewicht festlegen</a>, um eine Prognose zu sehen.</p>
        : forecastLines(state).map((line) => <p key={line}>{line}</p>)}
    </section>
  );
}

const ERROR_TEXT: Record<WeightError, string> = {
  KG_INVALID: "Bitte eine Zahl eingeben, z. B. 79,6",
  KG_OUT_OF_RANGE: `Das Gewicht muss zwischen ${WEIGHT_MIN_KG} und ${WEIGHT_MAX_KG} kg liegen.`,
  DATE_BEFORE_START: "Das Datum liegt vor dem Starttag.",
  DATE_IN_FUTURE: "Das Datum liegt in der Zukunft.",
};
const SAVE_FAILED = "Speichern fehlgeschlagen. Bitte noch einmal versuchen.";

interface EditProps { measurement: WeightMeasurement | null; startDate: LogicalDate | null; today: LogicalDate; onClose: () => void }

function EditDialog({ measurement, startDate, today, onClose }: EditProps) {
  const dateId = useId();
  const [date, setDate] = useState<string>(measurement?.logicalDate ?? today);
  const [text, setText] = useState(measurement ? formatOneDecimal(measurement.kg) : "");
  const [error, setError] = useState<WeightError | null>(null);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const isKgError = error === "KG_INVALID" || error === "KG_OUT_OF_RANGE";

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const kg = parseDecimalDe(text);
    // Das Datumsfeld liefert YYYY-MM-DD; leer kann es wegen `required` nicht abgeschickt werden.
    const day = date as LogicalDate;
    const problem = kgError(kg) ?? (measurement ? null : weightDateError(day, startDate, today));
    setError(problem);
    setFailed(false);
    if (problem || kg === null) return;
    setSaving(true);
    try {
      await (measurement ? editWeight(measurement.id, kg) : addWeight(day, kg));
      onClose();
    } catch {
      setFailed(true);
      setSaving(false);
    }
  };

  return (
    <Dialog title={measurement ? "Messung bearbeiten" : "Gewicht erfassen"} onClose={onClose}>
      <form onSubmit={(e) => void submit(e)}>
        {measurement ? <p>Datum: {formatDate(measurement.logicalDate)}</p> : (
          <div className="field">
            <label htmlFor={dateId}>Datum</label>
            <input id={dateId} type="date" required value={date} min={startDate ?? undefined} max={today} disabled={saving}
              onChange={(e) => { setDate(e.target.value); setError(null); }} />
            {error && !isKgError && <p className="error" role="alert">{ERROR_TEXT[error]}</p>}
          </div>
        )}
        <NumberField label="Gewicht (kg)" value={text} decimal disabled={saving} error={error && isKgError ? ERROR_TEXT[error] : undefined}
          onChange={(t) => { setText(t); setError(null); }} />
        {failed && <p className="error" role="alert">{SAVE_FAILED}</p>}
        <div className="actions">
          <button type="button" onClick={onClose}>Abbrechen</button>
          <button className="primary" type="submit" disabled={saving}>Speichern</button>
        </div>
      </form>
    </Dialog>
  );
}

function DeleteDialog({ measurement: m, onClose, onDeleted }: { measurement: WeightMeasurement; onClose: () => void; onDeleted: (m: WeightMeasurement) => void }) {
  const [failed, setFailed] = useState(false);
  const remove = async () => {
    try {
      onDeleted(await deleteWeight(m.id));
      onClose();
    } catch {
      setFailed(true);
    }
  };
  return (
    <Dialog title="Messung löschen?" onClose={onClose}>
      <p>Die Messung {formatKg(m.kg)} vom {formatDate(m.logicalDate)} wird gelöscht.</p>
      {failed && <p className="error" role="alert">Löschen fehlgeschlagen. Bitte noch einmal versuchen.</p>}
      <div className="actions">
        <button onClick={onClose}>Abbrechen</button>
        <button className="danger" onClick={() => void remove()}>Löschen</button>
      </div>
    </Dialog>
  );
}
