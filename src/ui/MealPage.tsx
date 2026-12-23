// Mahlzeit oder Gericht mit Zutaten auf einer Seite: Name, Zutaten, Gesamtgewicht, Portion, Kalorien.
// Portiert aus intake/photo (PhotoViewModel, PhotoEntryScreen, edit/ComponentEditScreen); im Original sind Vorschlag und Bearbeiten zwei Seiten.

import { type FormEvent, useEffect, useState } from "react";
import { db, loadSettings } from "../data/db";
import { addManualIntake, deleteDish, deleteIntake, editIntake, repeatIntake, restoreIntake, saveDish } from "../data/intake";
import * as C from "../domain/composition";
import { formatKcal, formatWhole } from "../domain/format";
import { MAX_KCAL_PER_ENTRY, MIN_KCAL_PER_ENTRY, dishOriginOf, nameError, validateIntake } from "../domain/intake";
import { DEFAULT_SETTINGS, type Dish, type IntakeEntry, type KcalSource } from "../domain/model";
import { dishText } from "../domain/recipe";
import type { LogicalDate } from "../domain/time";
import { ServingsDialog, useCopyText } from "./CopyText";
import { Dialog } from "./Dialog";
import { FoodDialog, formatPer100g } from "./FoodDialog";
import { nameErrorText, useAction } from "./MealForm";
import type { Notice } from "./Snackbar";
import { TextField } from "./TextField";
import { Icon } from "./icons";

/** Was die Seite zeigt: neue Mahlzeit, Vorschlag aus einem Foto, Eintrag, Kopie eines Eintrags, Gericht oder neues Gericht. */
type Target = { kind: "new" | "photo" } | { kind: "entry" | "copy"; entry: IntakeEntry } | { kind: "dish"; dish: Dish | null };
interface Draft { target: Target; meal: C.Meal; name: string; /** Von Hand eingegebene kcal; null = aus den Zutaten. */ kcalText: string | null; factors: C.PortionFactors }

async function load(params: URLSearchParams): Promise<Draft | null> {
  const factors = C.portionFactors((await loadSettings()) ?? DEFAULT_SETTINGS);
  const name = params.get("name") ?? "";
  const dishId = params.get("gericht");
  const copyId = params.get("kopie");
  const entryId = params.get("eintrag") ?? copyId;
  if (dishId === "neu") return { target: { kind: "dish", dish: null }, meal: C.emptyMeal(name), name, kcalText: null, factors };
  const stored = dishId ? await db.dishes.get(dishId) : entryId ? await db.intake.get(entryId) : null;
  if (stored === null) return { target: { kind: "new" }, meal: C.emptyMeal(name), name, kcalText: null, factors };
  if (!stored || (entryId && !stored.composition)) return null;
  const meal = stored.composition ? C.mealOf(stored.composition) : C.emptyMeal(stored.name);
  return {
    target: dishId ? { kind: "dish", dish: stored as Dish } : { kind: copyId ? "copy" : "entry", entry: stored as IntakeEntry },
    // Ein einfaches Gericht behält seine kcal, bis die erste Zutat sie ersetzt (D-112).
    meal, name: stored.name, kcalText: stored.kcal === C.mealKcal(meal) ? null : String(stored.kcal), factors,
  };
}

interface Props { params: URLSearchParams; date: LogicalDate; onDone: () => void; onNotice: (n: Notice) => void }

export function MealPage({ params, date, onDone, onNotice }: Props) {
  const [draft, setDraft] = useState<Draft | null>(null);
  useEffect(() => {
    let open = true;
    // Fehlt der Eintrag inzwischen, geht es zurück zur Liste.
    void load(params).then((d) => open && (d ? setDraft(d) : onDone()));
    return () => { open = false; };
  }, []);
  return draft && <Editor draft={draft} setDraft={(change) => setDraft((d) => d && change(d))} date={date} onDone={onDone} onNotice={onNotice} />;
}

/** Vorschlag der KI zum Prüfen und Speichern. */
export function NewMeal({ meal, ...props }: { meal: C.Meal; date: LogicalDate; onDone: () => void; onNotice: (n: Notice) => void }) {
  const [draft, setDraft] = useState<Draft | null>(null);
  useEffect(() => {
    void loadSettings().then((s) => setDraft({ target: { kind: "photo" }, meal, name: meal.name, kcalText: null, factors: C.portionFactors(s ?? DEFAULT_SETTINGS) }));
  }, []);
  return draft && <Editor draft={draft} setDraft={(change) => setDraft((d) => d && change(d))} {...props} />;
}

export const SOURCE_LABEL: Record<KcalSource, string> = { BLS: "BLS", AI: "KI-Schätzung", USER: "eigener Wert" };
const PORTIONS = [{ choice: "SMALL", label: "klein" }, { choice: "MEDIUM", label: "mittel" }, { choice: "LARGE", label: "groß" }] as const;

interface EditorProps { draft: Draft; setDraft: (change: (d: Draft) => Draft) => void; date: LogicalDate; onDone: () => void; onNotice: (n: Notice) => void }

function Editor({ draft, setDraft, date, onDone, onNotice }: EditorProps) {
  const { target, meal, name, kcalText, factors } = draft;
  const [clamped, setClamped] = useState<{ id: string; max: number } | null>(null);
  const [food, setFood] = useState<{ id: string; name: string } | "new" | null>(null);
  const [confirm, setConfirm] = useState<"delete" | "replace" | "copy" | null>(null);
  const { copy, dialog: copyDialog } = useCopyText(onNotice);
  const [touched, setTouched] = useState(false);
  const { run, error } = useAction();

  const calculated = C.mealKcal(meal);
  const text = kcalText ?? String(calculated);
  const { input, errors } = validateIntake(name, text);
  const empty = meal.components.length === 0;
  const wrongName = touched ? nameErrorText(nameError(name), "") : undefined;
  const composition = () => C.toStored(meal);

  // Jede Änderung an den Zutaten ersetzt von Hand eingegebene kcal.
  const update = (change: (m: C.Meal) => C.Meal) => {
    setClamped(null);
    setDraft((d) => ({ ...d, meal: change(d.meal), kcalText: null }));
  };
  const setGrams = (id: string, grams: number) => {
    const { meal: next, clampedTo } = C.setComponentGrams(meal, id, grams);
    update(() => next);
    if (clampedTo !== null) setClamped({ id, max: clampedTo });
  };
  const reset = () => {
    const before = { meal, kcalText };
    update(C.resetMeal);
    onNotice({ text: "Zurückgesetzt", undo: async () => setDraft((d) => ({ ...d, ...before })) });
  };

  const save = (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!input) return;
    void run(async () => {
      if (target.kind === "dish") {
        const rebased = C.toStored(C.rebaseMeal(meal));
        const result = await saveDish(name, text, { ...(target.dish && { id: target.dish.id }), composition: rebased });
        if (result.errors?.name === "DUPLICATE") return onNotice({ text: "Gibt es schon in der Gerichteliste" });
      } else if (target.kind === "entry") await editIntake(target.entry.id, input.name, input.kcal, { composition: composition() });
      else if (target.kind === "copy") await repeatIntake(target.entry, input.name, input.kcal, { composition: composition() });
      // Ausgangsstand für Portion und „Zurücksetzen“ bleibt die Schätzung.
      else if (target.kind === "photo") await addManualIntake(date, input.name, input.kcal, { source: "PHOTO_AI", composition: composition() });
      // Neuer Ausgangsstand, damit „klein/mittel/groß“ beim nächsten Öffnen etwas bewirkt.
      else await addManualIntake(date, input.name, input.kcal, { composition: C.toStored(C.rebaseMeal(meal)) });
      onDone();
    });
  };
  const addToDishes = (replace: boolean) => run(async () => {
    const origin = target.kind === "entry" || target.kind === "copy" ? dishOriginOf(target.entry.source) : target.kind === "photo" ? "PHOTO" : "MANUAL";
    const { errors: wrong } = await saveDish(name, text, { composition: C.toStored(C.rebaseMeal(meal)), origin, replace });
    setConfirm(wrong?.name === "DUPLICATE" ? "replace" : null);
    if (!wrong) onNotice({ text: replace ? "Gericht ersetzt" : "Zur Gerichteliste hinzugefügt" });
  });
  const remove = () => run(async () => {
    if (target.kind === "dish" && target.dish) await deleteDish(target.dish.id);
    if (target.kind === "entry") {
      await deleteIntake(target.entry.id);
      onNotice({ text: "Eintrag gelöscht", undo: () => restoreIntake(target.entry) });
    }
    onDone();
  });

  const editsDish = target.kind === "dish" && target.dish !== null;
  return (
    <>
      <form onSubmit={save}>
        {target.kind === "photo" && <p className="muted">Schätzung der KI. Prüfe vor allem die Mengen.</p>}
        <TextField label={target.kind === "dish" ? "Name des Gerichts" : "Name der Mahlzeit"} value={name} enterKeyHint="done" error={wrongName}
          onChange={(t) => setDraft((d) => ({ ...d, name: t }))} />
        {meal.editable ? (
          <section className="card meal" aria-label="Zutaten">
            {empty && <p className="muted">Noch keine Zutaten</p>}
            {meal.components.map((c) => (
              <div key={c.id} className="component">
                <button type="button" className="row" aria-label={`Lebensmittel für ${c.name} wählen`} onClick={() => setFood({ id: c.id, name: c.name })}>
                  <span className="grow">{c.name}<small>{formatPer100g(c.kcalPer100g)} · {SOURCE_LABEL[c.source]}</small></span>
                </button>
                <div className="controls">
                  <CommitNumber label={`${c.name}: Gramm`} value={c.grams} onCommit={(g) => setGrams(c.id, g)} />
                  <span>g</span>
                  <strong className="grow">{formatKcal(C.componentKcal(c))}</strong>
                  <button type="button" className="icon" aria-pressed={c.locked} aria-label={`${c.name}: Menge festhalten`} onClick={() => update((m) => C.toggleLock(m, c.id))}>
                    <Icon name={c.locked ? "lock" : "unlock"} />
                  </button>
                  {meal.components.length > 1 && (
                    <button type="button" className="icon" aria-label={`${c.name} löschen`} onClick={() => update((m) => C.removeComponent(m, c.id))}><Icon name="delete" /></button>
                  )}
                </div>
                {clamped?.id === c.id && <p className="error" role="alert">Höchstens {clamped.max} g, solange das Gesamtgewicht {meal.totalGrams} g ist</p>}
              </div>
            ))}
            <button type="button" className="outlined full" onClick={() => setFood("new")}>Zutat hinzufügen</button>
            {meal.components.length > 1 && (
              <div className="total">
                <div className="controls">
                  <span className="grow">Gesamtgewicht</span>
                  <CommitNumber label="Gesamtgewicht in g" value={meal.totalGrams} disabled={!C.totalEditable(meal)} onCommit={(g) => update((m) => C.setTotalGrams(m, g))} />
                  <span>g</span>
                  <button type="button" className="icon" aria-pressed={!meal.totalOpen} aria-label="Gesamtgewicht festhalten" onClick={() => update(C.toggleTotalLock)}>
                    <Icon name={meal.totalOpen ? "unlock" : "lock"} />
                  </button>
                </div>
                <p className="muted">
                  {!C.totalEditable(meal) ? "Alle Mengen sind festgehalten. Tippe auf ein Schloss, um eine Zutat freizugeben."
                    : meal.totalOpen ? "Gesamtgewicht frei: Änderst du eine Zutat, ändert sich das Gesamtgewicht."
                      : "Gesamtgewicht fest: Änderst du eine Zutat, verteilt sich der Rest auf die freien Zutaten."}
                </p>
              </div>
            )}
          </section>
        ) : <p className="muted">Diese Mahlzeit wurde ohne Zutaten geschätzt. Du kannst Portion, Name und Kalorien ändern.</p>}

        {(!meal.editable || meal.baseline.totalGrams > 0) && (
          <>
            <div className="segments portions" role="group" aria-label="Portion">
              {PORTIONS.map(({ choice, label }) => {
                const m = C.applyPortion(meal, choice, factors);
                return (
                  <button key={choice} type="button" aria-pressed={meal.portion === choice} onClick={() => update((x) => C.applyPortion(x, choice, factors))}>
                    {label}<small>{meal.editable && `${formatWhole(m.totalGrams)} g · `}{formatKcal(C.mealKcal(m))}</small>
                  </button>
                );
              })}
            </div>
            {meal.editable && <button type="button" className="full" onClick={reset}>Zutaten zurücksetzen</button>}
          </>
        )}

        <TextField label="Kalorien (kcal)" value={text} inputMode="numeric" enterKeyHint="done"
          error={errors?.kcal && (!empty || kcalText !== null || touched) ? `Zwischen ${MIN_KCAL_PER_ENTRY} und ${MAX_KCAL_PER_ENTRY} kcal` : undefined}
          onChange={(t) => setDraft((d) => ({ ...d, kcalText: t }))} />
        {kcalText !== null && !empty && kcalText !== String(calculated) && (
          <p className="muted">Von Hand eingetragen. Aus den Zutaten: {formatKcal(calculated)}</p>
        )}
        {error}
        <button className="primary full" type="submit">{target.kind === "copy" ? "Hinzufügen" : "Speichern"}</button>
        {target.kind === "dish" && !empty && <button type="button" className="outlined full gap" disabled={!input} onClick={() => setConfirm("copy")}>Als Text kopieren</button>}
        <div className="side-actions gap">
          {target.kind !== "dish" && <button type="button" disabled={!input} onClick={() => void addToDishes(false)}>Zur Gerichteliste</button>}
          {target.kind === "entry" && <button type="button" className="danger" onClick={() => void remove()}>Löschen</button>}
          {editsDish && <button type="button" className="danger" onClick={() => setConfirm("delete")}>Löschen</button>}
          <button type="button" onClick={onDone}>Abbrechen</button>
        </div>
      </form>
      {food && (
        <FoodDialog {...(food !== "new" && { current: food.name })} onClose={() => setFood(null)}
          onAdd={(f, grams) => { update((m) => C.addComponent(m, f, grams)); setFood(null); }}
          onChange={(f) => {
            if (food !== "new") {
              const own = { name: food.name, source: "USER" as const, blsCode: null };
              update((m) => C.setFood(m, food.id, { ...own, ...f }));
            }
            setFood(null);
          }} />
      )}
      {confirm === "copy" && input && (
        <ServingsDialog onClose={() => setConfirm(null)}
          onServings={(n) => { setConfirm(null); void copy(dishText(input.name, meal.components, input.kcal, n)); }} />
      )}
      {copyDialog}
      {confirm === "replace" && (
        <Dialog title={`Gericht „${name.trim()}“ ersetzen?`} onClose={() => setConfirm(null)}>
          <p>Kalorien und Zutaten werden durch diesen Stand ersetzt. Bereits eingetragene Tage bleiben unverändert.</p>
          <div className="actions">
            <button onClick={() => setConfirm(null)}>Abbrechen</button>
            <button className="primary" onClick={() => void addToDishes(true)}>Ersetzen</button>
          </div>
        </Dialog>
      )}
      {confirm === "delete" && (
        <Dialog title="Gericht löschen?" onClose={() => setConfirm(null)}>
          <p>„{name}“ wird aus der Liste entfernt. Bereits erfasste Einträge bleiben erhalten.</p>
          <div className="actions">
            <button onClick={() => setConfirm(null)}>Abbrechen</button>
            <button className="danger" onClick={() => void remove()}>Löschen</button>
          </div>
        </Dialog>
      )}
    </>
  );
}

/** Ganzzahl, die erst beim Verlassen des Feldes oder mit „Fertig“ gilt; sonst würde jede Ziffer die Gewichte neu verteilen. */
export function CommitNumber({ label, value, disabled = false, onCommit }: { label: string; value: number; disabled?: boolean; onCommit: (n: number) => void }) {
  const [text, setText] = useState<string | null>(null);
  const commit = () => {
    if (text && Number(text) !== value) onCommit(Number(text));
    setText(null);
  };
  return (
    <input className="number-input" inputMode="numeric" enterKeyHint="done" autoComplete="off" aria-label={label} disabled={disabled} value={text ?? String(value)}
      onFocus={(e) => e.target.select()} onChange={(e) => setText(e.target.value.replace(/\D/g, "").slice(0, 5))} onBlur={commit}
      onKeyDown={(e) => {
        if (e.key !== "Enter") return;
        e.preventDefault();
        e.currentTarget.blur();
      }} />
  );
}
