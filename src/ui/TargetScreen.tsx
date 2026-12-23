// Zielmarke: Zieldefizit mit 6-Monats-Schätzung und optionales Zielgewicht. Portiert aus feature-profile/target.

import { useLiveQuery } from "dexie-react-hooks";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { db, loadSettings } from "../data/db";
import { loadDaySummaries } from "../data/days";
import { setTargetDeficit, setTargetWeight } from "../data/settings";
import { settingsAt } from "../domain/balance";
import { EnergyConstants, deficitSteps, sixMonthLossKg, targetWeightRange } from "../domain/energy";
import { formatKcal, formatOneDecimal, parseDecimalDe } from "../domain/format";
import type { Profile } from "../domain/model";
import { deficitLimit } from "../domain/settings";
import { type LogicalDate, minusDays } from "../domain/time";
import { useAction } from "./MealForm";
import { TextField } from "./TextField";
import { useToday } from "./hooks";

export function TargetScreen({ profile }: { profile: Profile }) {
  const today = useToday();
  const data = useLiveQuery(async () => ({
    max: deficitLimit(await loadDaySummaries(minusDays(today, EnergyConstants.DEFICIT_HISTORY_DAYS - 1), today, today), today),
    deficit: settingsAt(today, await db.settingsPeriods.toArray())?.targetDeficitKcal ?? 0,
    targetKg: (await loadSettings())?.targetWeightKg ?? null,
  }), [today]);
  if (!data) return null;
  return (
    <>
      {data.max && <Deficit today={today} stored={data.deficit} max={data.max.valueKcal} locked={data.max.locked} />}
      <TargetWeight stored={data.targetKg} min={targetWeightRange(profile.heightCm).min} />
    </>
  );
}

function Deficit({ today, stored, max, locked }: { today: LogicalDate; stored: number; max: number; locked: boolean }) {
  // Wert beim Ziehen; gespeichert wird erst beim Loslassen.
  const [drag, setDrag] = useState<number | null>(null);
  const { run, error } = useAction();
  const slider = useRef<HTMLInputElement>(null);
  const shown = locked ? stored : Math.min(Math.max(drag ?? stored, EnergyConstants.DEFICIT_MIN), max);
  const showSlider = !locked && deficitSteps(max).length > 1;

  // Reacts onChange meldet schon jede Bewegung; das „change“ des Browsers kommt beim Loslassen, auch bei Tastatur und TalkBack.
  const commit = useRef((_: number) => {});
  commit.current = (kcal) => void run(async () => {
    try {
      await setTargetDeficit(today, kcal);
    } catch (e) {
      setDrag(null);
      throw e;
    }
  });
  useEffect(() => {
    const el = slider.current;
    const onRelease = () => commit.current(Number(el!.value));
    el?.addEventListener("change", onRelease);
    return () => el?.removeEventListener("change", onRelease);
  }, [showSlider]);

  return (
    <section className="card stack">
      <h2>Zieldefizit: {formatKcal(shown)} pro Tag</h2>
      {showSlider && (
        <div>
          <input ref={slider} type="range" aria-label="Zieldefizit" aria-valuetext={`${shown} kcal pro Tag`} min={EnergyConstants.DEFICIT_MIN} max={max}
            step={EnergyConstants.DEFICIT_STEP} value={shown} onChange={(e) => setDrag(Number(e.target.value))} />
          <p className="muted range"><span>{EnergyConstants.DEFICIT_MIN}</span><span>{max}</span></p>
        </div>
      )}
      {locked && <p>Nach deinen bisherigen Werten ist im Moment kein Defizit von mindestens 100 kcal pro Tag möglich. Der Regler ist deshalb gesperrt.</p>}
      {error}
      <p>Erwarteter Verlust in 6 Monaten: ca. {formatOneDecimal(sixMonthLossKg(shown))} kg (Schätzung)</p>
      <p className="muted">Eine Änderung gilt ab heute, frühere Tage behalten ihren Wert.</p>
    </section>
  );
}

function TargetWeight({ stored, min }: { stored: number | null; min: number }) {
  // null = unverändert, dann erscheint der gespeicherte Wert.
  const [text, setText] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  const [saved, setSaved] = useState(false);
  const { run, error } = useAction();
  const shown = text ?? (stored === null ? "" : formatOneDecimal(stored));

  const apply = (e: FormEvent) => {
    e.preventDefault();
    const kg = text === null ? stored : text.trim() === "" ? null : parseDecimalDe(text);
    if (shown.trim() !== "" && (kg === null || kg < min)) return setInvalid(true);
    void run(async () => {
      await setTargetWeight(kg);
      setText(null);
      setSaved(true);
    });
  };

  return (
    <form className="card stack" onSubmit={apply}>
      <TextField label="Zielgewicht in kg (optional)" inputMode="decimal" value={shown} error={invalid ? `Bitte einen Wert ab ${formatOneDecimal(min)} kg eingeben` : undefined}
        onChange={(t) => { setText(t); setInvalid(false); setSaved(false); }} />
      <p className="muted">mindestens {formatOneDecimal(min)} kg; ein leeres Feld löscht das Zielgewicht</p>
      {error}
      <button className="primary" type="submit">Übernehmen</button>
      {saved && <p role="status">{stored === null ? "Kein Zielgewicht gesetzt" : "Gespeichert"}</p>}
    </form>
  );
}
