// Barcode-Erfassung: scannen oder Nummer eingeben, Produkt nachschlagen, Menge prüfen, speichern. Portiert aus feature-intake/barcode.

import { type FormEvent, useEffect, useRef, useState } from "react";
import { addManualIntake, saveDish } from "../data/intake";
import { lookupProduct } from "../data/products";
import { formatKcal } from "../domain/format";
import { MAX_KCAL_PER_ENTRY, MIN_KCAL_PER_ENTRY, nameError } from "../domain/intake";
import { MAX_GRAMS, MAX_KCAL_PER_100G, type ProductCard, type ProductResult, cardOf, cardValues, parseBarcode } from "../domain/product";
import type { LogicalDate } from "../domain/time";
import { Dialog } from "./Dialog";
import { nameErrorText, useAction } from "./MealForm";
import type { Notice } from "./Snackbar";
import { TextField } from "./TextField";
import { type ScanError, canScan, startScan } from "./scanner";

type Failure = Exclude<ProductResult["kind"], "FOUND" | "NO_KCAL"> | ScanError;
type State = { kind: "idle" } | { kind: "loading" } | { kind: "card"; card: ProductCard } | { kind: "error"; failure: Failure };

const ERROR_TEXT: Record<Failure, string> = {
  NOT_FOUND: "Produkt nicht gefunden",
  NETWORK: "Keine Verbindung zu Open Food Facts. Bitte später erneut versuchen.",
  UNAVAILABLE: "Open Food Facts ist gerade nicht erreichbar.",
  CAMERA: "Die Kamera ist gerade nicht verfügbar. Versuche es erneut oder gib die Nummer ein.",
  DENIED: "Kein Zugriff auf die Kamera. Erlaube sie in den Einstellungen des Browsers oder gib die Nummer ein.",
};

/** `onDone` führt zurück zur Tagesliste, nach dem Speichern oder für die manuelle Eingabe. */
export function BarcodeScreen({ date, onDone, onNotice }: { date: LogicalDate; onDone: () => void; onNotice: (n: Notice) => void }) {
  const [state, setState] = useState<State>({ kind: "idle" });
  const [scanning, setScanning] = useState(false);
  const [scannable, setScannable] = useState<boolean | null>(null);
  const [text, setText] = useState("");
  const [invalid, setInvalid] = useState(false);
  // Antworten auf abgebrochene Anfragen zählen nicht.
  const request = useRef(0);
  useEffect(() => {
    void canScan().then(setScannable);
  }, []);

  const search = async (code: string) => {
    const own = ++request.current;
    setScanning(false);
    setState({ kind: "loading" });
    const result = await lookupProduct(code);
    if (own !== request.current) return;
    setState(result.kind === "FOUND" || result.kind === "NO_KCAL" ? { kind: "card", card: cardOf(result) } : { kind: "error", failure: result.kind });
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const code = parseBarcode(text);
    setInvalid(!code);
    if (code) void search(code);
  };
  const reset = () => {
    request.current++;
    setState({ kind: "idle" });
  };
  const onScanError = (error: ScanError) => {
    setScanning(false);
    setState({ kind: "error", failure: error });
  };
  if (scannable === null) return null;

  const scanner = scanning && <ScanDialog onCode={(code) => void search(code)} onError={onScanError} onClose={() => setScanning(false)} />;
  if (state.kind === "loading") {
    return (
      <>
        <p role="status">Produkt wird gesucht …</p>
        <button className="outlined full" onClick={reset}>Abbrechen</button>
      </>
    );
  }
  if (state.kind === "card") {
    return (
      <>
        <CardForm card={state.card} date={date} onChange={(card) => setState({ kind: "card", card })} onSaved={onDone} onNotice={onNotice}
          onRescan={() => (scannable ? setScanning(true) : reset())} onCancel={reset} rescanLabel={scannable ? "Neu scannen" : "Andere Nummer"} />
        {scanner}
      </>
    );
  }
  return (
    <>
      {state.kind === "error" && <p className="error" role="alert">{ERROR_TEXT[state.failure]}</p>}
      <p>Die Barcode-Nummer wird an Open Food Facts gesendet.</p>
      {scannable
        ? <button className="primary full" onClick={() => setScanning(true)}>{state.kind === "error" ? "Erneut scannen" : "Scannen"}</button>
        : <p className="muted">Dieser Browser kann Barcodes nicht mit der Kamera lesen. Gib stattdessen die Nummer unter dem Strichcode ein.</p>}
      <form className="number" onSubmit={submit}>
        <TextField label="Barcode-Nummer" value={text} inputMode="numeric" enterKeyHint="search"
          error={invalid ? "8 bis 14 Ziffern" : undefined} onChange={(t) => { setText(t); setInvalid(false); }} />
        <button className={`${scannable ? "outlined" : "primary"} full`} type="submit">Produkt suchen</button>
      </form>
      {state.kind === "error" && <button className="full" onClick={onDone}>Manuell eintragen</button>}
      {scanner}
    </>
  );
}

function ScanDialog({ onCode, onError, onClose }: { onCode: (code: string) => void; onError: (e: ScanError) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const handlers = useRef({ onCode, onError });
  handlers.current = { onCode, onError };
  useEffect(() => startScan(video.current!, (c) => handlers.current.onCode(c), (e) => handlers.current.onError(e)), []);
  return (
    <Dialog title="Barcode scannen" onClose={onClose}>
      <video ref={video} className="scan" muted playsInline aria-label="Kamerabild" />
      <p>Halte den Strichcode ruhig und gut beleuchtet ins Bild.</p>
      <div className="actions"><button onClick={onClose}>Abbrechen</button></div>
    </Dialog>
  );
}

interface CardProps {
  card: ProductCard; date: LogicalDate; rescanLabel: string;
  onChange: (card: ProductCard) => void; onSaved: () => void; onRescan: () => void; onCancel: () => void; onNotice: (n: Notice) => void;
}

function CardForm({ card, date, rescanLabel, onChange, onSaved, onRescan, onCancel, onNotice }: CardProps) {
  const { run, error } = useAction();
  const { kcalPer100g, grams, kcal, canSave } = cardValues(card);
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!canSave || kcal === null) return;
    void run(async () => {
      await addManualIntake(date, card.name, kcal, { source: "BARCODE" });
      onSaved();
    });
  };
  const addToDishes = () => run(async () => {
    const { errors } = await saveDish(card.name, String(kcal), { origin: "BARCODE" });
    onNotice({ text: errors ? "Gibt es schon in der Gerichteliste" : "Zur Gerichteliste hinzugefügt" });
  });
  return (
    <form onSubmit={save}>
      <TextField label="Name" value={card.name} enterKeyHint="next" error={nameErrorText(nameError(card.name), "")} onChange={(name) => onChange({ ...card, name })} />
      <TextField label="kcal pro 100 g" value={card.kcalText} inputMode="decimal" enterKeyHint="next"
        error={kcalPer100g === null ? `Pflichtfeld, 0 bis ${MAX_KCAL_PER_100G}` : undefined} onChange={(kcalText) => onChange({ ...card, kcalText })} />
      <TextField label="Menge in g" value={card.gramsText} inputMode="numeric" enterKeyHint="done"
        error={grams === null ? `Ganzzahl von 1 bis ${MAX_GRAMS}` : undefined} onChange={(gramsText) => onChange({ ...card, gramsText })} />
      <p className="sum" aria-live="polite">{kcal === null ? "– kcal" : formatKcal(kcal)}</p>
      {kcal !== null && (kcal < MIN_KCAL_PER_ENTRY || kcal > MAX_KCAL_PER_ENTRY) && (
        <p className="error">Ein Eintrag muss zwischen {MIN_KCAL_PER_ENTRY} und {MAX_KCAL_PER_ENTRY} kcal haben.</p>
      )}
      <p className="muted">Die Angaben stammen von Freiwilligen. Vergleiche sie mit der Packung.</p>
      {error}
      <button className="primary full" type="submit" disabled={!canSave}>Speichern</button>
      <div className="side-actions gap">
        <button type="button" disabled={!canSave} onClick={() => void addToDishes()}>Zur Gerichteliste</button>
        <button type="button" onClick={onRescan}>{rescanLabel}</button>
        <button type="button" onClick={onCancel}>Abbrechen</button>
      </div>
    </form>
  );
}
