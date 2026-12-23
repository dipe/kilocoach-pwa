// KI-Anbieter und Modellliste (D-87) mit ihren Regeln, portiert aus core-domain/settings (AiModels, AiDefaults). Gemini Nano entfällt im Browser.

export type AiProvider = "OPENROUTER" | "GEMINI";
export interface AiModel { provider: AiProvider; modelId: string }
/** `active` ist immer in `models` enthalten, `models` nie leer. */
export interface AiModels { models: AiModel[]; active: AiModel }

export const AI_PROVIDERS: readonly AiProvider[] = ["OPENROUTER", "GEMINI"];
export const PROVIDER_NAME: Record<AiProvider, string> = { OPENROUTER: "OpenRouter", GEMINI: "Google Gemini" };

/** Kostenlose Modelle mit Bildeingabe (Stand Dezember 2026). */
const OPENROUTER_DEFAULT: AiModel = { provider: "OPENROUTER", modelId: "google/gemma-4-31b-it:free" };
const GEMINI_DEFAULT: AiModel = { provider: "GEMINI", modelId: "gemini-3.5-flash-lite" };
export const DEFAULT_AI_MODELS: AiModels = { models: [OPENROUTER_DEFAULT, GEMINI_DEFAULT], active: OPENROUTER_DEFAULT };

export const sameModel = (a: AiModel, b: AiModel): boolean => a.provider === b.provider && a.modelId === b.modelId;
const has = (s: AiModels, m: AiModel) => s.models.some((x) => sameModel(x, m));

/** null bei leerer Modell-ID oder Duplikat. */
export function addModel(s: AiModels, { provider, modelId }: AiModel): AiModels | null {
  const model = { provider, modelId: modelId.trim() };
  return model.modelId === "" || has(s, model) ? null : { ...s, models: [...s.models, model] };
}
/** null beim letzten oder einem unbekannten Eintrag; nach dem aktiven wird der erste aktiv. */
export function removeModel(s: AiModels, model: AiModel): AiModels | null {
  if (s.models.length <= 1 || !has(s, model)) return null;
  const models = s.models.filter((m) => !sameModel(m, model));
  return { models, active: sameModel(s.active, model) ? models[0]! : s.active };
}
export const activateModel = (s: AiModels, model: AiModel): AiModels | null => (has(s, model) ? { ...s, active: model } : null);

/** Gespeicherter Stand; Fehlendes oder Unlesbares ergibt die Startliste. */
export function readModels(value: unknown): AiModels {
  const stored = value as Partial<AiModels> | undefined;
  const valid = (m: AiModel | undefined): m is AiModel => !!m && AI_PROVIDERS.includes(m.provider) && typeof m.modelId === "string" && m.modelId.trim() !== "";
  if (!Array.isArray(stored?.models) || stored.models.length === 0 || !stored.models.every(valid)) return DEFAULT_AI_MODELS;
  const { models, active } = stored;
  return { models, active: valid(active) && models.some((m) => sameModel(m, active)) ? active : models[0]! };
}
