// Einstellungen → KI: ein API-Key je Anbieter und die Modellliste (D-87). Portiert aus feature-profile/settings (AiSection, AiModelDialog).
// Ein gespeicherter Key wird nie wieder angezeigt.

import { useLiveQuery } from "dexie-react-hooks";
import { type FormEvent, useState } from "react";
import { type AiSettings, deleteApiKey, deleteModel, loadAiSettings, saveApiKey, saveNewModel, setActiveModel } from "../data/ai";
import { AI_PROVIDERS, type AiProvider, PROVIDER_NAME, sameModel } from "../domain/aiModels";
import { Dialog } from "./Dialog";
import { TextField } from "./TextField";
import { WithHelp } from "./Manual";
import { AI_HELP } from "./help";
import { Icon } from "./icons";

const KEY_PAGE: Record<AiProvider, { url: string; label: string }> = {
  OPENROUTER: { url: "https://openrouter.ai/settings/keys", label: "openrouter.ai" },
  GEMINI: { url: "https://aistudio.google.com/apikey", label: "Google AI Studio" },
};

/** In einem Unterordner teilt sich die App den Browser-Speicher mit den anderen Seiten der Domain. */
const SHARED_ORIGIN = location.pathname.replace(/index\.html$/, "") !== "/";

export function AiSection() {
  const ai = useLiveQuery(() => loadAiSettings());
  const [adding, setAdding] = useState(false);
  if (!ai) return null;
  return (
    <section className="card stack">
      <WithHelp about="KI" section={AI_HELP}><h2>KI</h2></WithHelp>
      <p className="muted">Schätzt Mahlzeiten aus einem Foto. Dafür brauchst du bei einem der beiden Anbieter einen eigenen API-Key.</p>
      {AI_PROVIDERS.map((p) => <KeyForm key={p} provider={p} hasKey={ai.hasKey[p]} />)}
      <p className="muted">
        Der Key bleibt in diesem Browser und ist nicht in der Sicherung enthalten. {SHARED_ORIGIN && "Andere Seiten unter derselben Domain könnten ihn lesen. "}
        Lege am besten einen eigenen Key nur für Kilocoach an, möglichst mit Ausgabenlimit.
      </p>
      <ModelList ai={ai} />
      <button className="outlined" onClick={() => setAdding(true)}>Modell hinzufügen</button>
      <p className="muted">Kostenlose Modelle sind begrenzt und können deine Fotos zur Verbesserung ihrer Dienste nutzen.</p>
      {adding && <ModelDialog onClose={() => setAdding(false)} />}
    </section>
  );
}

function KeyForm({ provider, hasKey }: { provider: AiProvider; hasKey: boolean }) {
  const [text, setText] = useState("");
  const [visible, setVisible] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const save = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    saveApiKey(provider, text).then(() => { setText(""); setVisible(false); }, () => setInvalid(true));
  };
  return (
    <form className="key" onSubmit={save}>
      <TextField label={`API-Key für ${PROVIDER_NAME[provider]}`} type={visible ? "text" : "password"} value={text} enterKeyHint="done"
        error={invalid ? "Der Key enthält unzulässige Zeichen" : undefined} onChange={(t) => { setText(t); setInvalid(false); }} />
      <p className="muted" aria-live="polite">
        {hasKey ? "Key hinterlegt" : <>Kein Key hinterlegt. Anlegen bei <a href={KEY_PAGE[provider].url} target="_blank" rel="noreferrer">{KEY_PAGE[provider].label}</a></>}
      </p>
      <div className="side-actions">
        <button className="outlined" type="submit" disabled={!text.trim()}>Speichern</button>
        {text && <button type="button" onClick={() => setVisible(!visible)}>{visible ? "Verbergen" : "Zeigen"}</button>}
        {hasKey && <button type="button" className="danger" onClick={() => void deleteApiKey(provider)}>Key löschen</button>}
      </div>
    </form>
  );
}

function ModelList({ ai }: { ai: AiSettings }) {
  return (
    <fieldset className="models">
      <legend>Modell</legend>
      {ai.models.map((m) => (
        <div key={`${m.provider} ${m.modelId}`} className="model">
          <label>
            <input type="radio" name="ai-model" checked={sameModel(m, ai.active)} onChange={() => void setActiveModel(m)} />
            <span>{m.modelId}<small>{PROVIDER_NAME[m.provider]}{!ai.hasKey[m.provider] && " · Key fehlt"}</small></span>
          </label>
          {ai.models.length > 1 && (
            <button type="button" className="icon" aria-label={`Modell ${m.modelId} löschen`} onClick={() => void deleteModel(m)}><Icon name="delete" /></button>
          )}
        </div>
      ))}
    </fieldset>
  );
}

function ModelDialog({ onClose }: { onClose: () => void }) {
  const [provider, setProvider] = useState<AiProvider>("OPENROUTER");
  const [modelId, setModelId] = useState("");
  const [duplicate, setDuplicate] = useState(false);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (await saveNewModel({ provider, modelId })) onClose();
    else setDuplicate(true);
  };
  return (
    <Dialog title="Modell hinzufügen" onClose={onClose}>
      <form onSubmit={(e) => void save(e)}>
        <div className="segments" role="group" aria-label="Anbieter">
          {AI_PROVIDERS.map((p) => <button key={p} type="button" aria-pressed={p === provider} onClick={() => { setProvider(p); setDuplicate(false); }}>{PROVIDER_NAME[p]}</button>)}
        </div>
        <TextField label="Modell-ID" value={modelId} enterKeyHint="done" error={duplicate ? "Dieses Modell gibt es schon in der Liste" : undefined}
          onChange={(t) => { setModelId(t); setDuplicate(false); }} />
        <p className="muted">Kopiere die ID von openrouter.ai/models oder aus Google AI Studio. Das Modell muss Bilder verstehen.</p>
        <div className="actions">
          <button type="button" onClick={onClose}>Abbrechen</button>
          <button className="primary" type="submit" disabled={!modelId.trim()}>Hinzufügen</button>
        </div>
      </form>
    </Dialog>
  );
}
