// Foto-Erfassung (D-56 bis D-59): Foto aufnehmen oder wählen, ansehen, schätzen lassen, Vorschlag bearbeiten. Portiert aus intake/photo.
// Das Foto wird nicht gespeichert; übertragen wird es erst mit „Kalorien schätzen“.

import { useLiveQuery } from "dexie-react-hooks";
import { type ChangeEvent, useEffect, useRef, useState } from "react";
import { type EstimateFailure, estimatePhoto, loadAiSettings } from "../data/ai";
import { loadFoods } from "../data/foodCatalog";
import { PROVIDER_NAME } from "../domain/aiModels";
import type { Meal } from "../domain/composition";
import { mealFromEstimate } from "../domain/estimate";
import type { LogicalDate } from "../domain/time";
import { NewMeal } from "./MealPage";
import type { Notice } from "./Snackbar";
import { preparePhoto } from "./photo";

type Failure = EstimateFailure | "UNREADABLE";
type State = { kind: "idle" | "loading" } | { kind: "error"; failure: Failure; detail?: string | undefined } | { kind: "suggestion"; meal: Meal };

const ERROR_TEXT: Record<Failure, string> = {
  NO_KEY: "Für die Schätzung fehlt ein gültiger API-Key. Hinterlege ihn in den Einstellungen unter „KI“ oder trage die Kalorien manuell ein.",
  NETWORK: "Keine Verbindung zum Anbieter. Prüfe dein Netz und versuche es erneut oder trage die Kalorien manuell ein.",
  RATE_LIMITED: "Das Modell ist gerade ausgelastet oder dein Kontingent ist verbraucht. Versuche es später oder trage die Kalorien manuell ein.",
  INVALID_RESPONSE: "Die Antwort der KI war nicht brauchbar. Versuche es erneut oder trage die Kalorien manuell ein.",
  UNAVAILABLE: "Das gewählte Modell ist nicht erreichbar. Wähle in den Einstellungen unter „KI“ ein anderes Modell oder trage die Kalorien manuell ein.",
  UNREADABLE: "Foto nicht lesbar. Wähle ein anderes Foto oder trage die Kalorien manuell ein.",
};
const SETTINGS_LINK = <a className="button full" href="#/mehr/einstellungen">Zu Einstellungen → KI</a>;

export function PhotoScreen({ date, onDone, onNotice }: { date: LogicalDate; onDone: () => void; onNotice: (n: Notice) => void }) {
  const ai = useLiveQuery(() => loadAiSettings());
  const [photo, setPhoto] = useState<{ file: File; url: string } | null>(null);
  const [state, setState] = useState<State>({ kind: "idle" });
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo]);

  const pick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setPhoto({ file, url: URL.createObjectURL(file) });
    setState({ kind: "idle" });
  };
  const estimate = async () => {
    if (!photo) return;
    const own = new AbortController();
    request.current = own;
    setState({ kind: "loading" });
    const next = await suggest(photo.file, own.signal);
    if (!own.signal.aborted) setState(next);
  };
  const cancel = () => {
    request.current?.abort();
    setState({ kind: "idle" });
  };
  if (!ai) return null;
  if (state.kind === "suggestion") return <NewMeal meal={state.meal} date={date} onDone={onDone} onNotice={onNotice} />;

  const image = photo && <img className="photo" src={photo.url} alt="Foto der Mahlzeit" onError={() => setState({ kind: "error", failure: "UNREADABLE" })} />;
  if (state.kind === "loading") {
    return (
      <>
        {image}
        <p role="status">Kalorien werden geschätzt …</p>
        <button className="outlined full" onClick={cancel}>Abbrechen</button>
      </>
    );
  }
  const failure = state.kind === "error" ? state.failure : null;
  const hasKey = ai.hasKey[ai.active.provider];
  return (
    <>
      {failure !== "UNREADABLE" && image}
      {failure && <p className="error" role="alert">{ERROR_TEXT[failure]}</p>}
      {state.kind === "error" && state.detail && <p className="detail muted">Details: {state.detail}</p>}
      {!hasKey && !failure && <p>Für die Schätzung brauchst du einen eigenen API-Key für {Object.values(ai.hasKey).some(Boolean) ? PROVIDER_NAME[ai.active.provider] : "OpenRouter oder Google Gemini"}.</p>}
      {(!hasKey || failure === "NO_KEY" || failure === "UNAVAILABLE") && SETTINGS_LINK}
      {photo && failure !== "UNREADABLE" && hasKey && (
        <>
          <p className="muted">Das Foto wird zur Schätzung an {PROVIDER_NAME[ai.active.provider]} übertragen.</p>
          <button className="primary full" onClick={() => void estimate()}>{failure ? "Erneut versuchen" : "Kalorien schätzen"}</button>
        </>
      )}
      {!photo && hasKey && <p>Fotografiere deine Mahlzeit oder wähle ein vorhandenes Foto.</p>}
      {hasKey && (
        <div className="two gap">
          <label className="button">{photo ? "Neu aufnehmen" : "Foto aufnehmen"}<input type="file" accept="image/*" capture="environment" onChange={pick} /></label>
          <label className="button">{photo ? "Anderes Foto" : "Aus Galerie"}<input type="file" accept="image/*" onChange={pick} /></label>
        </div>
      )}
      <button className="full" onClick={onDone}>Manuell eintragen</button>
    </>
  );
}

async function suggest(file: File, signal: AbortSignal): Promise<State> {
  let jpeg: string;
  try {
    jpeg = await preparePhoto(file);
  } catch {
    return { kind: "error", failure: "UNREADABLE" };
  }
  const result = await estimatePhoto(jpeg, { signal });
  if (result.kind === "FAILURE") return { kind: "error", failure: result.failure, detail: result.detail };
  // Ohne Nährwerttabelle gelten die Brennwerte der KI.
  return { kind: "suggestion", meal: mealFromEstimate(result.estimate, await loadFoods().catch(() => [])) };
}
