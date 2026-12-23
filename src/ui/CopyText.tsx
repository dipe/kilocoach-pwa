// Text in die Zwischenablage kopieren; geht das nicht, zeigt ein Dialog ihn zum Markieren. Dazu die Abfrage der Portionen für ein Gericht.

import { type FormEvent, useState } from "react";
import { MAX_SERVINGS, parseServings } from "../domain/recipe";
import { Dialog } from "./Dialog";
import type { Notice } from "./Snackbar";
import { TextField } from "./TextField";

export function useCopyText(onNotice: (n: Notice) => void) {
  const [shown, setShown] = useState<string | null>(null);
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onNotice({ text: "Text kopiert" });
    } catch {
      setShown(text);
    }
  };
  const dialog = shown !== null && (
    <Dialog title="Text kopieren" onClose={() => setShown(null)}>
      <div className="field"><textarea readOnly aria-label="Rezept mit Kalorien" value={shown} onFocus={(e) => e.target.select()} /></div>
      <div className="actions"><button onClick={() => setShown(null)}>Schließen</button></div>
    </Dialog>
  );
  return { copy, dialog };
}

export const SERVINGS_ERROR = `Bitte eine Zahl von 1 bis ${MAX_SERVINGS} eingeben`;

export function ServingsDialog({ onClose, onServings }: { onClose: () => void; onServings: (servings: number) => void }) {
  const [text, setText] = useState("");
  const [touched, setTouched] = useState(false);
  const servings = parseServings(text);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (servings !== null) onServings(servings);
  };
  return (
    <Dialog title="Als Text kopieren" onClose={onClose}>
      <form onSubmit={submit}>
        <p>Das Gericht ist eine Portion. Für wie viele Portionen soll die Zutatenliste sein?</p>
        <TextField label="Portionen" value={text} inputMode="numeric" enterKeyHint="done" onChange={setText}
          error={servings === null && (touched || text !== "") ? SERVINGS_ERROR : undefined} />
        <div className="actions">
          <button type="button" onClick={onClose}>Abbrechen</button>
          <button type="submit" className="primary">Kopieren</button>
        </div>
      </form>
    </Dialog>
  );
}
