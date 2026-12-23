// API-Keys und Modellliste speichern, Foto schätzen lassen. Portiert aus ai-estimation (OpenRouterEstimator, GeminiEstimator, ActiveModelEstimator).
// Keys liegen je Anbieter in einem eigenen kv-Eintrag: Eine Sicherung enthält nur den Eintrag „app“, Keys also nie (D-14).
// Ein Key geht nur im Kopf der Anfrage an seinen Anbieter, nie in Adresse, Fehlermeldungen oder Konsole.

import { type AiModel, type AiModels, type AiProvider, activateModel, addModel, readModels, removeModel } from "../domain/aiModels";
import { MEAL_PROMPT, type MealEstimate, parseEstimate } from "../domain/estimate";
import { type KilocoachDb, db } from "./db";

interface Context { database?: KilocoachDb }

const KEY_ROW: Record<AiProvider, string> = { OPENROUTER: "openrouter_api_key", GEMINI: "gemini_api_key" };
const MODELS_ROW = "ai_models";

async function readKey(provider: AiProvider, database: KilocoachDb): Promise<string | null> {
  const value = (await database.kv.get(KEY_ROW[provider]))?.value;
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}
const loadModels = async (database: KilocoachDb): Promise<AiModels> => readModels((await database.kv.get(MODELS_ROW))?.value);

export interface AiSettings extends AiModels { hasKey: Record<AiProvider, boolean> }

/** Zustand für die Oberfläche: nennt nur, ob ein Key da ist, nie den Key selbst. */
export async function loadAiSettings({ database = db }: Context = {}): Promise<AiSettings> {
  const [models, openRouter, gemini] = await Promise.all([loadModels(database), readKey("OPENROUTER", database), readKey("GEMINI", database)]);
  return { ...models, hasKey: { OPENROUTER: openRouter !== null, GEMINI: gemini !== null } };
}

/** Speichert den Key. Hat der Anbieter des aktiven Modells keinen, wird das erste Modell dieses Anbieters aktiv. */
export async function saveApiKey(provider: AiProvider, key: string, { database = db }: Context = {}): Promise<void> {
  const value = key.trim();
  // Nur sichtbare ASCII-Zeichen sind im Kopf einer Anfrage erlaubt.
  if (!/^[\x21-\x7e]+$/.test(value)) throw new RangeError("Ungültiger Key");
  await database.transaction("rw", database.kv, async () => {
    await database.kv.put({ key: KEY_ROW[provider], value });
    const models = await loadModels(database);
    const own = models.models.find((m) => m.provider === provider);
    if (own && !(await readKey(models.active.provider, database))) await database.kv.put({ key: MODELS_ROW, value: { ...models, active: own } });
  });
}

export async function deleteApiKey(provider: AiProvider, { database = db }: Context = {}): Promise<void> {
  await database.kv.delete(KEY_ROW[provider]);
}

/** false, wenn die Regeln der Liste die Änderung ablehnen. */
function changeModels(change: (s: AiModels) => AiModels | null, { database = db }: Context): Promise<boolean> {
  return database.transaction("rw", database.kv, async () => {
    const next = change(await loadModels(database));
    if (next) await database.kv.put({ key: MODELS_ROW, value: next });
    return next !== null;
  });
}
export const saveNewModel = (model: AiModel, context: Context = {}) => changeModels((s) => addModel(s, model), context);
export const deleteModel = (model: AiModel, context: Context = {}) => changeModels((s) => removeModel(s, model), context);
export const setActiveModel = (model: AiModel, context: Context = {}) => changeModels((s) => activateModel(s, model), context);

export type EstimateFailure = "NO_KEY" | "NETWORK" | "RATE_LIMITED" | "INVALID_RESPONSE" | "UNAVAILABLE";
export type EstimateResult = { kind: "SUCCESS"; estimate: MealEstimate } | { kind: "FAILURE"; failure: EstimateFailure; /** Status und Meldung des Anbieters, nie der Key. */ detail?: string };

/** Kostenlose Modelle brauchen oft länger als die 30 Sekunden des Originals. */
const TIMEOUT_MS = 60_000;
const TEMPERATURE = 0.2;

interface Call { url: string; headers: Record<string, string>; body: unknown; textOf: (response: any) => unknown }

function callFor({ provider, modelId }: AiModel, key: string, jpegBase64: string): Call {
  if (provider === "GEMINI") {
    return {
      url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelId)}:generateContent`,
      headers: { "x-goog-api-key": key },
      body: {
        contents: [{ parts: [{ text: MEAL_PROMPT }, { inline_data: { mime_type: "image/jpeg", data: jpegBase64 } }] }],
        generationConfig: { temperature: TEMPERATURE, responseMimeType: "application/json" },
      },
      textOf: (r) => r.candidates[0].content.parts.map((p: { text?: string }) => p.text ?? "").join(""),
    };
  }
  return {
    url: "https://openrouter.ai/api/v1/chat/completions",
    headers: { Authorization: `Bearer ${key}` },
    body: {
      model: modelId, temperature: TEMPERATURE,
      messages: [{ role: "user", content: [{ type: "text", text: MEAL_PROMPT }, { type: "image_url", image_url: { url: `data:image/jpeg;base64,${jpegBase64}` } }] }],
    },
    textOf: (r) => r.choices[0].message.content,
  };
}

const DETAIL_MAX = 300;

/** Meldung des Anbieters für die Anzeige: ohne Key, in einer Zeile, gekürzt. Auch andere Zeichenketten in Key-Form fallen weg. */
function clean(text: string, key: string): string {
  const line = text.replaceAll(key, "•••").replace(/\b(sk-|AIza)[\w-]{6,}/g, "•••").replace(/\s+/g, " ").trim();
  return line.length > DETAIL_MAX ? `${line.slice(0, DETAIL_MAX)} …` : line;
}

/** „Status 429: …“ mit der Meldung aus der Antwort; HTML-Fehlerseiten bleiben weg. */
function statusDetail(status: number, body: string, key: string): string {
  let message: unknown;
  try {
    const error = JSON.parse(body)?.error;
    // OpenRouter reicht die eigentliche Ursache des Modellanbieters in metadata.raw durch.
    message = [error?.message, error?.metadata?.raw].filter((m) => typeof m === "string" && m).join(" – ");
  } catch {
    message = body.trimStart().startsWith("<") ? "" : body;
  }
  const text = clean(String(message), key);
  return text ? `Status ${status}: ${text}` : `Status ${status}`;
}

/** Warum eine Antwort unbrauchbar war: Abbruchgrund des Modells und der Anfang seines Textes. */
function answerDetail(response: any, answer: string, key: string): string | undefined {
  const reason = response?.promptFeedback?.blockReason ?? response?.candidates?.[0]?.finishReason ?? response?.choices?.[0]?.finish_reason;
  const parts = [typeof reason === "string" && `Ende: ${clean(reason, key)}`, answer.trim() && `Antwort: ${clean(answer, key)}`].filter(Boolean);
  return parts.length ? parts.join(". ") : undefined;
}

function failureOf(status: number, body: string): EstimateFailure {
  if (status === 401 || status === 403 || (status === 400 && body.includes("API_KEY_INVALID"))) return "NO_KEY";
  return status === 429 ? "RATE_LIMITED" : "UNAVAILABLE";
}

/** Schickt das Foto (JPEG, Base64) an das aktive Modell. Wirft nie; ohne Key gibt es keine Anfrage. */
export async function estimatePhoto(
  jpegBase64: string, { signal, timeoutMs = TIMEOUT_MS, database = db }: Context & { signal?: AbortSignal; timeoutMs?: number } = {},
): Promise<EstimateResult> {
  const failed = (failure: EstimateFailure, detail?: string): EstimateResult => ({ kind: "FAILURE", failure, ...(detail && { detail }) });
  const { active } = await loadModels(database);
  const key = await readKey(active.provider, database);
  if (!key) return failed("NO_KEY");
  const call = callFor(active, key, jpegBase64);
  const controller = new AbortController();
  const abort = () => controller.abort();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; abort(); }, timeoutMs);
  signal?.addEventListener("abort", abort);
  if (signal?.aborted) abort();
  let status: number;
  let text: string;
  try {
    // Höchstens die Herkunft ohne Pfad: Google-Keys lassen sich auf eine Webseite beschränken, dafür muss sie mitgehen.
    const response = await fetch(call.url, {
      method: "POST", headers: { "Content-Type": "application/json", ...call.headers }, body: JSON.stringify(call.body),
      credentials: "omit", referrerPolicy: "strict-origin", signal: controller.signal,
    });
    status = response.status;
    text = await response.text();
  } catch {
    return failed("NETWORK", timedOut ? `Keine Antwort nach ${Math.round(timeoutMs / 1000)} Sekunden` : undefined);
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", abort);
  }
  if (status !== 200) return failed(failureOf(status, text), statusDetail(status, text, key));
  let response: any;
  let answer = "";
  try {
    response = JSON.parse(text);
    // OpenRouter meldet Fehler des Modells auch mit Status 200.
    if (typeof response.error?.code === "number") return failed(failureOf(response.error.code, ""), statusDetail(response.error.code, text, key));
    answer = String(call.textOf(response) ?? "");
    const estimate = parseEstimate(answer);
    if (estimate) return { kind: "SUCCESS", estimate };
  } catch {
    // Kein JSON oder ein unerwarteter Aufbau.
  }
  return failed("INVALID_RESPONSE", answerDetail(response, answer, key));
}
