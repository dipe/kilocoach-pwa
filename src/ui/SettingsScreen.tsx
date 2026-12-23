// Einstellungen: Basisfaktor, Schritte-Sockel, Portionsgrößen, KI und „Daten“ mit Export (JSON, CSV), Import mit Vorschau und Sicherheits-Backups.
// Portiert aus feature-profile/settings (SettingsScreen, HealthConnectSection, DataSection, DataViewModel, ImportPreviewDialog). Import nie ohne Vorschau.

import { useLiveQuery } from "dexie-react-hooks";
import { type ReactNode, useRef, useState } from "react";
import {
  type BackupDataType, type BackupError, type BackupWarning, type ImportMode, type ImportPreview, type ImportResult, BackupImportError,
  deleteAllData, exportJson, importBackup, lastExportAt, markExported, previewBackup,
} from "../data/backup";
import { exportCsv } from "../data/csvExport";
import { db, loadSettings } from "../data/db";
import { stepBaseFactor, stepPortion, stepStepBaseline } from "../data/settings";
import { settingsAt } from "../domain/balance";
import { PORTION_LARGE, PORTION_SMALL, portionFactors } from "../domain/composition";
import { BaseFactor, EnergyConstants } from "../domain/energy";
import { formatDate, formatFactor, formatWhole } from "../domain/format";
import { DEFAULT_SETTINGS } from "../domain/model";
import { STEP_BASELINE_MAX, snapStepBaseline } from "../domain/settings";
import { deviceZone, logicalDayOf } from "../domain/time";
import { AiSection } from "./AiSection";
import { Dialog } from "./Dialog";
import { WithHelp } from "./Manual";
import { Stepper } from "./Stepper";
import { DATA_HELP } from "./help";
import { useToday } from "./hooks";

type DialogState =
  | { kind: "preview"; text: string; preview: ImportPreview }
  | { kind: "result"; result: ImportResult }
  | { kind: "invalid"; errors: BackupError[] }
  | { kind: "message"; text: string }
  | { kind: "delete" };

export function SettingsScreen() {
  return (
    <>
      <CalculationSection />
      <PortionSection />
      <AiSection />
      <DataSection />
      <section className="card stack">
        <h2>Quellen</h2>
        <p>Produktdaten: <a href="https://world.openfoodfacts.org" target="_blank" rel="noreferrer">Open Food Facts</a>, Lizenz ODbL</p>
        <p>
          Nährwerte: Max Rubner-Institut (2025): <a href="https://doi.org/10.25826/Data20251217-134202-0" target="_blank" rel="noreferrer">Bundeslebensmittelschlüssel (BLS)</a>,
          Version 4.0 – Deutsche Nährstoffdatenbank. Karlsruhe. Lizenz CC BY 4.0. In Kilocoach sind nur die Energiewerte übernommen.
        </p>
      </section>
    </>
  );
}

function CalculationSection() {
  const today = useToday();
  const data = useLiveQuery(async () => ({
    period: settingsAt(today, await db.settingsPeriods.toArray()),
    baseline: snapStepBaseline(((await loadSettings()) ?? DEFAULT_SETTINGS).stepBaseline),
  }), [today]);
  if (!data) return null;
  const factor = data.period && BaseFactor.snap(data.period.baseFactor);
  return (
    <>
      {factor !== null && (
        <section className="card stack">
          <h2>Basisfaktor</h2>
          <Stepper label="Basisfaktor" value={formatFactor(factor)} canDecrease={factor > EnergyConstants.BASE_FACTOR_MIN}
            canIncrease={factor < EnergyConstants.BASE_FACTOR_MAX} onStep={(direction) => stepBaseFactor(today, direction)} />
          <p className="muted">
            Dein Verbrauch im Alltag ohne Sport, als Vielfaches des Grundumsatzes. Ein höherer Wert heißt: Du bist im Alltag aktiver. Eine Änderung gilt ab heute.
          </p>
        </section>
      )}
      <section className="card stack">
        <h2>Schritte-Sockel pro Tag</h2>
        <Stepper label="Schritte-Sockel" value={formatWhole(data.baseline)} canDecrease={data.baseline > 0} canIncrease={data.baseline < STEP_BASELINE_MAX}
          onStep={(direction) => stepStepBaseline(today, direction)} />
        <p className="muted">
          Schritte über dem Sockel zählen als „Gehen“ (100 Schritte = 1 Minute). Der Basisfaktor sollte einen Tag mit etwa so vielen Schritten abbilden.
          Eine Änderung gilt ab heute.
        </p>
      </section>
    </>
  );
}

function PortionSection() {
  const factors = useLiveQuery(async () => portionFactors((await loadSettings()) ?? DEFAULT_SETTINGS));
  if (!factors) return null;
  const sizes = [
    { size: "small", label: "Klein", value: factors.small, ...PORTION_SMALL },
    { size: "large", label: "Groß", value: factors.large, ...PORTION_LARGE },
  ] as const;
  return (
    <section className="card stack">
      <h2>Portionsgrößen</h2>
      {sizes.map((s) => (
        <div key={s.size}>
          <p>{s.label}</p>
          <Stepper label={`Portion ${s.label}`} value={`${Math.round(s.value * 100)} %`} canDecrease={s.value > s.min} canIncrease={s.value < s.max}
            onStep={(direction) => stepPortion(s.size, direction)} />
        </div>
      ))}
      <p className="muted">Gilt für „klein“ und „groß“ bei Mahlzeiten mit Zutaten; „mittel“ ist immer 100 %.</p>
    </section>
  );
}

function DataSection() {
  const fileInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const last = useLiveQuery(async () => (await lastExportAt()) ?? null);
  const safetyBackups = useLiveQuery(() => db.safetyBackups.orderBy("name").reverse().toArray());

  const run = async (action: () => Promise<DialogState>, failure: string) => {
    if (busy) return;
    setBusy(true);
    try {
      setDialog(await action());
    } catch (e) {
      setDialog(e instanceof BackupImportError ? { kind: "invalid", errors: e.errors } : { kind: "message", text: failure });
    } finally {
      setBusy(false);
    }
  };

  const onExport = () => run(async () => {
    const now = Date.now();
    download(`kilocoach-backup-${logicalDayOf(now, deviceZone())}.json`, await exportJson(db, now));
    await markExported(now);
    return { kind: "message", text: "Die Sicherung wurde erstellt. Du findest sie in deinen Downloads." };
  }, "Der Export ist fehlgeschlagen. Bitte noch einmal versuchen.");

  const onExportCsv = () => run(async () => {
    const now = Date.now();
    download(`kilocoach-export-${logicalDayOf(now, deviceZone())}.zip`, await exportCsv({ now }), "application/zip");
    return { kind: "message", text: "Die Tabellen wurden erstellt. Du findest sie als ZIP-Datei in deinen Downloads." };
  }, "Der Export ist fehlgeschlagen. Bitte noch einmal versuchen.");

  const onFile = (file: File) => run(async () => {
    const text = await file.text();
    const preview = previewBackup(text);
    return preview.errors.length > 0 ? { kind: "invalid", errors: preview.errors } : { kind: "preview", text, preview };
  }, "Die Datei konnte nicht gelesen werden.");

  const onImport = (text: string, mode: ImportMode) => run(
    async () => ({ kind: "result", result: await importBackup(text, mode) }),
    "Der Import ist fehlgeschlagen. Bitte noch einmal versuchen.",
  );

  const onDeleteAll = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await deleteAllData();
      // Ohne Profil zeigt die App den Erststart; danach soll sie auf der Startseite beginnen.
      location.hash = "#/";
    } catch {
      setBusy(false);
      setDialog({ kind: "message", text: "Das Löschen ist fehlgeschlagen. Es wurde nichts gelöscht." });
    }
  };

  const close = () => setDialog(null);
  const lastText = last === null ? "Noch keine Sicherung exportiert."
    : last === undefined ? undefined : `Letzte Sicherung: ${formatDate(logicalDayOf(last, deviceZone()))}`;
  return (
    <>
      <section className="card stack">
        <WithHelp about="Daten" section={DATA_HELP}><h2>Daten</h2></WithHelp>
        <p className="muted">
          Deine Daten liegen nur in diesem Browser. Eine Sicherung schützt vor Verlust und lässt sich auch in die Android-App importieren.
        </p>
        <p>{lastText ?? "\u00a0"}</p>
        <button className="primary" disabled={busy} onClick={() => void onExport()}>Daten exportieren (JSON)</button>
        <button className="outlined" disabled={busy} onClick={() => fileInput.current?.click()}>Daten importieren</button>
        <input ref={fileInput} type="file" hidden aria-label="Sicherungsdatei" accept=".json,application/json,text/*,application/octet-stream"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void onFile(file);
            // Dieselbe Datei muss sich noch einmal wählen lassen.
            e.target.value = "";
          }} />
        <button className="outlined" disabled={busy} onClick={() => void onExportCsv()}>Tabellen exportieren (CSV)</button>
        <p className="muted">Tage, Mahlzeiten, Aktivitäten und Gewichte zum Auswerten in Excel und Co. Die Tabellen ersetzen keine Sicherung.</p>
      </section>
      {safetyBackups && safetyBackups.length > 0 && (
        <section className="card stack">
          <h2>Sicherheits-Backups</h2>
          <p className="muted">Stand vor den letzten Importen. Zum Wiederherstellen herunterladen und mit „Ersetzen“ importieren.</p>
          {safetyBackups.map((b) => (
            <button key={b.name} className="outlined" onClick={() => download(b.name, b.json)}>{safetyBackupLabel(b.name)} herunterladen</button>
          ))}
        </section>
      )}
      <section className="card stack">
        <h2>Alle Daten löschen</h2>
        <p className="muted">Entfernt alles, was Kilocoach in diesem Browser gespeichert hat, zum Beispiel bevor du das Gerät weitergibst.</p>
        <button className="outlined danger" disabled={busy} onClick={() => setDialog({ kind: "delete" })}>Alle Daten löschen</button>
      </section>
      {dialog?.kind === "delete" && <DeleteDialog lastText={lastText} busy={busy} onConfirm={() => void onDeleteAll()} onClose={close} />}
      {dialog?.kind === "preview" && (
        <PreviewDialog preview={dialog.preview} busy={busy} onConfirm={(mode) => void onImport(dialog.text, mode)} onClose={close} />
      )}
      {dialog?.kind === "result" && (
        <InfoDialog title="Import abgeschlossen" onClose={close}>
          <ul className="plain">
            {TYPES.map(([type, label]) => {
              const r = dialog.result.perType[type];
              return <li key={type}>{label}: {r.added} hinzugefügt, {r.updated} aktualisiert, {r.unchanged} unverändert</li>;
            })}
          </ul>
          <Warnings warnings={dialog.result.warnings} />
          <p className="muted">Der vorherige Stand wurde als Sicherheits-Backup in der App abgelegt.</p>
        </InfoDialog>
      )}
      {dialog?.kind === "invalid" && (
        <InfoDialog title="Datei nicht importierbar" onClose={close}>
          <p>Die Datei kann nicht importiert werden. Es wurde nichts verändert.</p>
          <ul>{[...new Set(dialog.errors.map((e) => e.code))].map((code) => <li key={code}>{ERROR_TEXT[code]}</li>)}</ul>
        </InfoDialog>
      )}
      {dialog?.kind === "message" && <InfoDialog title="Daten" onClose={close}><p>{dialog.text}</p></InfoDialog>}
    </>
  );
}

function PreviewDialog({ preview: p, busy, onConfirm, onClose }: { preview: ImportPreview; busy: boolean; onConfirm: (mode: ImportMode) => void; onClose: () => void }) {
  const [mode, setMode] = useState<ImportMode>("MERGE");
  const option = (value: ImportMode, label: string) => (
    <label className="chip">
      <input type="radio" name="mode" checked={mode === value} disabled={busy} onChange={() => setMode(value)} />
      {label}
    </label>
  );
  return (
    <Dialog title="Import-Vorschau" onClose={onClose}>
      <p>Dateiversion: {p.schemaVersion}</p>
      {p.dateFrom && p.dateTo && <p>Zeitraum: {formatDate(p.dateFrom)} bis {formatDate(p.dateTo)}</p>}
      <ul className="plain">{TYPES.map(([type, label]) => <li key={type}>{label}: {p.counts[type]}</li>)}</ul>
      <Warnings warnings={p.warnings} />
      <div className="chips">
        {option("MERGE", "Zusammenführen")}
        {option("REPLACE", "Ersetzen")}
      </div>
      {mode === "MERGE" ? <p>Vorhandene Daten bleiben, neuere Einträge aus der Datei gewinnen.</p> : (
        <p className="error">
          Achtung: Alle vorhandenen Daten in der App werden gelöscht und durch den Inhalt der Datei ersetzt. Vorher wird ein Sicherheits-Backup angelegt.
        </p>
      )}
      <div className="actions">
        <button onClick={onClose} disabled={busy}>Abbrechen</button>
        <button className="primary" disabled={busy} onClick={() => onConfirm(mode)}>Importieren</button>
      </div>
    </Dialog>
  );
}

function DeleteDialog({ lastText, busy, onConfirm, onClose }: { lastText: string | undefined; busy: boolean; onConfirm: () => void; onClose: () => void }) {
  const [sure, setSure] = useState(false);
  return (
    <Dialog title="Alle Daten löschen?" onClose={onClose}>
      <p>Gelöscht werden Profil, Einträge, Gerichte, Messungen, Einstellungen, API-Keys und die Sicherheits-Backups. Das lässt sich nicht rückgängig machen.</p>
      <p>{lastText} Nur mit einer exportierten Datei kannst du deine Daten zurückholen.</p>
      <label className="check">
        <input type="checkbox" checked={sure} disabled={busy} onChange={(e) => setSure(e.target.checked)} />
        Ja, alles endgültig löschen
      </label>
      <div className="actions">
        <button onClick={onClose} disabled={busy}>Abbrechen</button>
        <button className="danger" disabled={busy || !sure} onClick={onConfirm}>Löschen</button>
      </div>
    </Dialog>
  );
}

function InfoDialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <Dialog title={title} onClose={onClose}>
      {children}
      <div className="actions"><button onClick={onClose}>OK</button></div>
    </Dialog>
  );
}

function Warnings({ warnings }: { warnings: BackupWarning[] }) {
  return [...new Set(warnings.map((w) => w.code))].map((code) => (
    <p key={code} className="error">Hinweis ({warnings.filter((w) => w.code === code).length}×): {WARNING_TEXT[code]}</p>
  ));
}

function download(name: string, content: string | Uint8Array<ArrayBuffer>, type = "application/json") {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  // Erst später freigeben, damit der Download sicher begonnen hat.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Aus dem UTC-Namen „kilocoach-backup-20250601-223015123.json“ wird Datum und Uhrzeit des Geräts. */
function safetyBackupLabel(name: string): string {
  const m = /(\d{4})(\d\d)(\d\d)-(\d\d)(\d\d)(\d\d)\d{3}\.json$/.exec(name);
  if (!m) return name;
  const date = new Date(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}Z`);
  return date.toLocaleString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

const TYPES: readonly (readonly [BackupDataType, string])[] = [
  ["profile", "Profil"], ["weights", "Gewichte"], ["intake", "Mahlzeiten und Getränke"], ["dishes", "Gerichte"], ["drinkTypes", "Getränketypen"],
  ["activityTypes", "Aktivitätstypen"], ["activities", "Aktivitäten"], ["dayRecords", "Tagesabschlüsse"], ["settings", "Einstellungen"],
  ["settingsPeriods", "Einstellungsperioden"],
];

const ERROR_TEXT: Record<BackupError["code"], string> = {
  NOT_JSON: "Das ist keine Kilocoach-Sicherung (kein gültiges JSON).",
  MISSING_SCHEMA_VERSION: "Die Datei enthält keine Versionsangabe.",
  NEWER_VERSION: "Die Datei stammt aus einer neueren Version der App. Bitte die App aktualisieren.",
  UNKNOWN_VERSION: "Die Version der Datei wird nicht unterstützt.",
  MISSING_FIELD: "In der Datei fehlen Pflichtangaben.",
  DUPLICATE_ID: "Die Datei enthält doppelte Einträge.",
  NEGATIVE_KCAL: "Die Datei enthält negative Kalorienwerte.",
  NON_POSITIVE_KG: "Die Datei enthält ungültige Gewichte.",
  UNKNOWN_ENUM_VALUE: "Die Datei enthält unbekannte Werte.",
  INVALID_VALUE: "Die Datei enthält ungültige Werte.",
  MIGRATION_FAILED: "Die Datei konnte nicht auf die aktuelle Version umgestellt werden.",
};

const WARNING_TEXT: Record<BackupWarning["code"], string> = {
  ORPHAN_DISH_ID: "Verweis auf ein fehlendes Gericht wird entfernt",
  ORPHAN_DRINK_TYPE_ID: "Verweis auf einen fehlenden Getränketyp wird entfernt",
  ORPHAN_ACTIVITY_TYPE_ID: "Aktivität mit fehlendem Typ zählt 0 kcal",
};
