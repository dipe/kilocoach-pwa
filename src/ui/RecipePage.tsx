// Rezept einfügen: Text einfügen, Zutaten von der KI zuordnen lassen, prüfen, als Gericht für eine Portion speichern und den ergänzten Text kopieren.

import { useLiveQuery } from "dexie-react-hooks";
import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { type EstimateFailure, analyzeRecipe, loadAiSettings } from "../data/ai";
import { loadFoods } from "../data/foodCatalog";
import { saveDish } from "../data/intake";
import { PROVIDER_NAME } from "../domain/aiModels";
import { toStored } from "../domain/composition";
import { formatKcal } from "../domain/format";
import { MAX_KCAL_PER_ENTRY, MIN_KCAL_PER_ENTRY, nameError } from "../domain/intake";
import { kcalFor } from "../domain/product";
import {
  MAX_ITEM_GRAMS, MAX_RECIPE_CHARS, MAX_SERVINGS, type Recipe, type RecipeItem, isServings, itemsKcal, portionKcal, portionMeal, recipeLines, recipeOf,
  recipeText, unusedLines,
} from "../domain/recipe";
import { Dialog } from "./Dialog";
import { FoodDialog, formatPer100g } from "./FoodDialog";
import { CommitNumber, SOURCE_LABEL } from "./MealPage";
import { nameErrorText, useAction } from "./MealForm";
import type { Notice } from "./Snackbar";
import { TextField } from "./TextField";
import { Icon } from "./icons";

const ERROR_TEXT: Record<EstimateFailure, string> = {
  NO_KEY: "Dafür fehlt ein gültiger API-Key. Hinterlege ihn in den Einstellungen unter „KI“.",
  NETWORK: "Keine Verbindung zum Anbieter. Prüfe dein Netz und versuche es erneut.",
  RATE_LIMITED: "Das Modell ist gerade ausgelastet oder dein Kontingent ist verbraucht. Versuche es später noch einmal.",
  INVALID_RESPONSE: "Die KI hat keine Zutaten erkannt. Prüfe den Text und versuche es erneut.",
  UNAVAILABLE: "Das gewählte Modell ist nicht erreichbar. Wähle in den Einstellungen unter „KI“ ein anderes.",
};
const EXAMPLE = "Zutaten für 4 Personen:\n* 500 g Rindergulasch\n* 2 EL Öl\n* 2 Möhren";

interface Props { onDone: () => void; onNotice: (n: Notice) => void }
type Error = { failure: EstimateFailure; detail?: string };

export function RecipePage({ onDone, onNotice }: Props) {
  const [text, setText] = useState("");
  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const restart = () => { setText(""); setRecipe(null); };
  return recipe
    ? <Review recipe={recipe} setRecipe={setRecipe} onBack={() => setRecipe(null)} onNext={restart} onDone={onDone} onNotice={onNotice} />
    : <Input text={text} setText={setText} onRecipe={setRecipe} onDone={onDone} />;
}

function Input({ text, setText, onRecipe, onDone }: { text: string; setText: (t: string) => void; onRecipe: (r: Recipe) => void; onDone: () => void }) {
  const ai = useLiveQuery(() => loadAiSettings());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const request = useRef<AbortController | null>(null);
  const id = useId();
  useEffect(() => () => request.current?.abort(), []);
  if (!ai) return null;
  const lines = recipeLines(text);
  const tooLong = text.length > MAX_RECIPE_CHARS;
  const hasKey = ai.hasKey[ai.active.provider];

  const analyze = async (e: FormEvent) => {
    e.preventDefault();
    if (loading) return;
    const own = new AbortController();
    request.current = own;
    setError(null);
    setLoading(true);
    const result = await analyzeRecipe(lines, { signal: own.signal });
    // Ohne Nährwerttabelle gelten die Werte der KI.
    const foods = result.kind === "SUCCESS" ? await loadFoods().catch(() => []) : [];
    if (own.signal.aborted) return;
    setLoading(false);
    if (result.kind === "SUCCESS") onRecipe(recipeOf(result.recipe, lines, foods));
    else setError(result);
  };
  const cancel = () => { request.current?.abort(); setLoading(false); };

  return (
    <form onSubmit={(e) => void analyze(e)}>
      <div className="field">
        <label htmlFor={id}>Zutatenliste, am besten mit „für … Personen“</label>
        <textarea id={id} value={text} placeholder={EXAMPLE} disabled={loading} aria-invalid={tooLong} aria-describedby={`${id}-hint`} onChange={(e) => setText(e.target.value)} />
        <p id={`${id}-hint`} className={tooLong ? "error" : "muted"}>
          {tooLong ? `Höchstens ${MAX_RECIPE_CHARS} Zeichen. Lass die Zubereitung weg.`
            : hasKey ? `Der Text wird an ${PROVIDER_NAME[ai.active.provider]} übertragen. Die Kalorien kommen aus dem BLS.` : "Zum Zuordnen der Zutaten brauchst du einen eigenen API-Key."}
        </p>
      </div>
      {error && <p className="error" role="alert">{ERROR_TEXT[error.failure]}</p>}
      {error?.detail && <p className="detail muted">Details: {error.detail}</p>}
      {(!hasKey || error?.failure === "NO_KEY" || error?.failure === "UNAVAILABLE") && <a className="button full gap" href="#/mehr/einstellungen">Zu Einstellungen → KI</a>}
      {loading ? (
        <>
          <p role="status">Zutaten werden zugeordnet …</p>
          <button key="cancel" type="button" className="outlined full" onClick={cancel}>Abbrechen</button>
        </>
      ) : (
        <>
          {hasKey && <button key="go" className="primary full gap" type="submit" disabled={lines.length === 0 || tooLong}>{error ? "Erneut versuchen" : "Kalorien berechnen"}</button>}
          <button type="button" className="full" onClick={onDone}>Abbrechen</button>
        </>
      )}
    </form>
  );
}

interface ReviewProps extends Props { recipe: Recipe; setRecipe: (change: (r: Recipe | null) => Recipe | null) => void; onBack: () => void; onNext: () => void }

function Review({ recipe, setRecipe, onBack, onNext, onDone, onNotice }: ReviewProps) {
  const { name, servings, items, lines } = recipe;
  const [servingsText, setServingsText] = useState(servings === null ? "" : String(servings));
  const [food, setFood] = useState<RecipeItem | "new" | null>(null);
  const [touched, setTouched] = useState(false);
  const [replace, setReplace] = useState(false);
  const [saved, setSaved] = useState(false);
  const [copyText, setCopyText] = useState<string | null>(null);
  const { run, error } = useAction();
  const top = useRef<HTMLParagraphElement>(null);
  // Die Seite bleibt dieselbe, der Inhalt wechselt: von oben beginnen und den neuen Stand vorlesen lassen.
  useEffect(() => { window.scrollTo(0, 0); top.current?.focus({ preventScroll: true }); }, [saved]);

  // Nach einer Änderung ist der gespeicherte Stand überholt.
  const change = (c: Partial<Recipe>) => { setSaved(false); setRecipe((r) => r && { ...r, ...c }); };
  const changeItem = (id: string, c: Partial<RecipeItem>) => change({ items: items.map((i) => (i.id === id ? { ...i, ...c } : i)) });
  const kcal = servings === null ? null : portionKcal(items, servings);
  const kcalOk = kcal !== null && kcal >= MIN_KCAL_PER_ENTRY && kcal <= MAX_KCAL_PER_ENTRY;
  const wrongName = nameError(name);
  const unused = unusedLines(recipe);

  const save = (overwrite: boolean) => run(async () => {
    setTouched(true);
    if (servings === null || !kcalOk || wrongName) return;
    const { errors } = await saveDish(name, String(kcal), { composition: toStored(portionMeal(name.trim(), items, servings)), replace: overwrite });
    setReplace(errors?.name === "DUPLICATE");
    if (!errors) setSaved(true);
  });
  const copy = async () => {
    const result = recipeText(recipe);
    try {
      await navigator.clipboard.writeText(result);
      onNotice({ text: "Text kopiert" });
    } catch {
      setCopyText(result);
    }
  };

  const total = <>Gesamt {formatKcal(itemsKcal(items))}{kcal !== null && <>, <strong>pro Portion {formatKcal(kcal)}</strong></>}</>;
  const copyDialog = copyText !== null && (
    <Dialog title="Text kopieren" onClose={() => setCopyText(null)}>
      <div className="field"><textarea readOnly aria-label="Rezept mit Kalorien" value={copyText} onFocus={(e) => e.target.select()} /></div>
      <div className="actions"><button onClick={() => setCopyText(null)}>Schließen</button></div>
    </Dialog>
  );
  if (saved) {
    return (
      <>
        <p ref={top} tabIndex={-1} className="sum">„{name.trim()}“ ist gespeichert. {total}</p>
        <button className="primary full" onClick={() => void copy()}>Als Text kopieren</button>
        <button className="outlined full gap" onClick={onNext}>Nächstes Rezept</button>
        <button className="outlined full gap" onClick={() => setSaved(false)}>Noch einmal bearbeiten</button>
        <button className="full gap" onClick={onDone}>Zur Liste</button>
        {copyDialog}
      </>
    );
  }
  return (
    <>
      <form onSubmit={(e) => { e.preventDefault(); void save(false); }}>
        <p ref={top} tabIndex={-1} className="muted">Prüfe Lebensmittel und Mengen, vor allem bei Öl, Fleisch und trockenen Zutaten. Die Mengen gelten für das ganze Rezept.</p>
        <TextField label="Name des Gerichts" value={name} enterKeyHint="done" error={touched ? nameErrorText(wrongName, "") : undefined} onChange={(t) => change({ name: t })} />
        <TextField label="Portionen" value={servingsText} inputMode="numeric" enterKeyHint="done"
          error={servings === null && (touched || servingsText !== "") ? `Bitte eine Zahl von 1 bis ${MAX_SERVINGS} eingeben` : undefined}
          onChange={(t) => { setServingsText(t); const n = /^\d+$/.test(t.trim()) ? Number(t) : NaN; change({ servings: isServings(n) ? n : null }); }} />
        <section className="card meal" aria-label="Zutaten">
          {items.map((i) => (
            <div key={i.id} className="component">
              {i.line !== null && <p className="line muted">{lines[i.line]!.replace(/^[\s*•–-]+/, "")}</p>}
              <button type="button" className="row" aria-label={`Lebensmittel für ${i.name} wählen`} onClick={() => setFood(i)}>
                <span className="grow">{i.name}<small className={i.source === "AI" ? "guess" : undefined}>{formatPer100g(i.kcalPer100g)} · {SOURCE_LABEL[i.source]}</small></span>
              </button>
              <div className="controls">
                <CommitNumber label={`${i.name}: Gramm`} value={i.grams} onCommit={(g) => changeItem(i.id, { grams: Math.min(Math.max(g, 1), MAX_ITEM_GRAMS) })} />
                <span>g</span>
                <strong className="grow">{formatKcal(Math.round(kcalFor(i.grams, i.kcalPer100g)))}</strong>
                {items.length > 1 && <button type="button" className="icon" aria-label={`${i.name} löschen`} onClick={() => change({ items: items.filter((x) => x !== i) })}><Icon name="delete" /></button>}
              </div>
            </div>
          ))}
          <button type="button" className="outlined full" onClick={() => setFood("new")}>Zutat hinzufügen</button>
        </section>
        {unused.length > 0 && (
          <details className="unused muted">
            <summary>{unused.length === 1 ? "1 Zeile" : `${unused.length} Zeilen`} ohne Zutat</summary>
            <ul>{unused.map((l, i) => <li key={i}>{l}</li>)}</ul>
          </details>
        )}
        <p className="sum" aria-live="polite">{total}</p>
        {kcal !== null && !kcalOk && <p className="error" role="alert">Eine Portion muss zwischen {MIN_KCAL_PER_ENTRY} und {MAX_KCAL_PER_ENTRY} kcal haben. Prüfe Portionen und Mengen.</p>}
        {error}
        <button className="primary full" type="submit">Als Gericht speichern</button>
        <button type="button" className="outlined full gap" onClick={() => void copy()}>Als Text kopieren</button>
        <button type="button" className="full gap" onClick={onBack}>Zurück zum Text</button>
      </form>
      {food && (
        <FoodDialog {...(food !== "new" && { current: food.name })} onClose={() => setFood(null)}
          onAdd={(f, grams) => {
            change({ items: [...items, { id: crypto.randomUUID(), line: null, ...f, grams }] });
            setFood(null);
          }}
          onChange={(f) => {
            if (food !== "new") changeItem(food.id, { source: "USER", blsCode: null, ...f });
            setFood(null);
          }} />
      )}
      {replace && (
        <Dialog title={`Gericht „${name.trim()}“ ersetzen?`} onClose={() => setReplace(false)}>
          <p>Kalorien und Zutaten werden durch diesen Stand ersetzt. Bereits eingetragene Tage bleiben unverändert.</p>
          <div className="actions">
            <button type="button" onClick={() => setReplace(false)}>Abbrechen</button>
            <button type="button" className="primary" onClick={() => void save(true)}>Ersetzen</button>
          </div>
        </Dialog>
      )}
      {copyDialog}
    </>
  );
}
