// Portiert aus OpenRouterEstimatorTest, GeminiEstimatorTest und ActiveModelEstimatorTest.
import "fake-indexeddb/auto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { DEFAULT_AI_MODELS, type AiModel } from "../domain/aiModels";
import { deleteApiKey, deleteModel, estimatePhoto, loadAiSettings, saveApiKey, saveNewModel, setActiveModel } from "./ai";
import { exportJson, importBackup } from "./backup";
import { KilocoachDb } from "./db";
import { seedIfEmpty } from "./seed";

let database: KilocoachDb;
let n = 0;
beforeEach(() => { database = new KilocoachDb(`ai-${n++}`); });
afterEach(() => vi.unstubAllGlobals());

const [OR, GEM] = DEFAULT_AI_MODELS.models as [AiModel, AiModel];
const MEAL = JSON.stringify({ name: "Reis", components: [{ name: "Reis, gekocht", grams: 200, kcalPer100g: 130 }] });
const openRouter = (content: unknown) => JSON.stringify({ choices: [{ message: { content } }] });
const gemini = (...texts: string[]) => JSON.stringify({ candidates: [{ content: { parts: texts.map((text) => ({ text })) } }] });
const answer = (body: string, status = 200) => {
  const mock = vi.fn<typeof fetch>(async () => new Response(body, { status }));
  vi.stubGlobal("fetch", mock);
  return mock;
};
const failure = async () => {
  const r = await estimatePhoto("AQID", { database });
  return r.kind === "FAILURE" ? r.failure : r.kind;
};

it("OpenRouter: Anfrage mit Key nur im Kopf", async () => {
  await saveApiKey("OPENROUTER", "  test-key ", { database });
  const mock = answer(openRouter(MEAL));
  expect(await estimatePhoto("AQID", { database })).toMatchObject({ kind: "SUCCESS", estimate: { name: "Reis" } });
  const [url, init] = mock.mock.calls[0]!;
  expect(url).toBe("https://openrouter.ai/api/v1/chat/completions");
  expect(init).toMatchObject({ method: "POST", credentials: "omit", headers: { Authorization: "Bearer test-key" } });
  expect(JSON.parse(String(init!.body))).toMatchObject({
    model: OR.modelId, temperature: 0.2, messages: [{ role: "user", content: [{ type: "text" }, { type: "image_url", image_url: { url: "data:image/jpeg;base64,AQID" } }] }],
  });
  expect(String(init!.body)).not.toContain("test-key");
});

it("Gemini: Anfrage, mehrere Textteile, Modell-ID als ein Pfadsegment", async () => {
  await saveApiKey("GEMINI", "test-key", { database });
  const model: AiModel = { provider: "GEMINI", modelId: "tunedModels/my model" };
  await saveNewModel(model, { database });
  await setActiveModel(model, { database });
  const mock = answer(gemini(MEAL.slice(0, 20), MEAL.slice(20)));
  expect(await estimatePhoto("AQID", { database })).toMatchObject({ kind: "SUCCESS" });
  const [url, init] = mock.mock.calls[0]!;
  expect(url).toBe("https://generativelanguage.googleapis.com/v1beta/models/tunedModels%2Fmy%20model:generateContent");
  expect(init!.headers).toMatchObject({ "x-goog-api-key": "test-key" });
  expect(JSON.parse(String(init!.body))).toMatchObject({
    contents: [{ parts: [{}, { inline_data: { mime_type: "image/jpeg", data: "AQID" } }] }], generationConfig: { temperature: 0.2, responseMimeType: "application/json" },
  });
  expect(String(init!.body)).not.toContain("test-key");
});

it("ohne Key keine Anfrage", async () => {
  const mock = answer(openRouter(MEAL));
  expect(await failure()).toBe("NO_KEY");
  expect(mock).not.toHaveBeenCalled();
});

it("Fehlerarten", async () => {
  await saveApiKey("OPENROUTER", "k", { database });
  for (const [status, expected] of [[401, "NO_KEY"], [403, "NO_KEY"], [429, "RATE_LIMITED"], [404, "UNAVAILABLE"], [503, "UNAVAILABLE"]] as const) {
    answer("", status);
    expect(await failure()).toBe(expected);
  }
  answer('{"error":{"code":400,"details":[{"reason":"API_KEY_INVALID"}]}}', 400);
  expect(await failure()).toBe("NO_KEY");
  answer('{"error":{"code":400}}', 400);
  expect(await failure()).toBe("UNAVAILABLE");
  answer('{"error":{"code":429,"message":"upstream"}}');
  expect(await failure()).toBe("RATE_LIMITED");
  for (const body of ["kein JSON", "null", "{}", '{"choices":[]}', openRouter(null), openRouter("kein JSON")]) {
    answer(body);
    expect(await failure()).toBe("INVALID_RESPONSE");
  }
  vi.stubGlobal("fetch", async () => { throw new TypeError("offline"); });
  expect(await failure()).toBe("NETWORK");
});

it("Zeitüberschreitung und Abbruch beenden die Anfrage", async () => {
  await saveApiKey("OPENROUTER", "k", { database });
  vi.stubGlobal("fetch", (_: string, init: RequestInit) => new Promise((_resolve, reject) => {
    if (init.signal!.aborted) reject(new Error("abgebrochen"));
    init.signal!.addEventListener("abort", () => reject(new Error("abgebrochen")));
  }));
  expect(await estimatePhoto("AQID", { database, timeoutMs: 10 })).toEqual({ kind: "FAILURE", failure: "NETWORK" });
  const own = new AbortController();
  setTimeout(() => own.abort(), 10);
  expect(await estimatePhoto("AQID", { database, signal: own.signal })).toEqual({ kind: "FAILURE", failure: "NETWORK" });
});

it("Keys: nur Vorhandensein sichtbar, Wechsel zum Anbieter mit Key, löschen", async () => {
  expect(await loadAiSettings({ database })).toEqual({ ...DEFAULT_AI_MODELS, hasKey: { OPENROUTER: false, GEMINI: false } });
  await saveApiKey("GEMINI", "geheim", { database });
  const s = await loadAiSettings({ database });
  expect(s).toMatchObject({ active: GEM, hasKey: { OPENROUTER: false, GEMINI: true } });
  expect(JSON.stringify(s)).not.toContain("geheim");
  await saveApiKey("OPENROUTER", "auch", { database });
  expect((await loadAiSettings({ database })).active).toEqual(GEM);
  for (const bad of ["", "  ", "a b", "schlüssel"]) await expect(saveApiKey("GEMINI", bad, { database })).rejects.toThrow(RangeError);
  await deleteApiKey("GEMINI", { database });
  expect((await loadAiSettings({ database })).hasKey).toEqual({ OPENROUTER: true, GEMINI: false });
  expect(await deleteModel(GEM, { database })).toBe(true);
  expect(await deleteModel(OR, { database })).toBe(false);
});

it("Sicherung enthält keinen Key, ein Import lässt ihn stehen", async () => {
  await seedIfEmpty(database);
  await saveApiKey("OPENROUTER", "sk-geheim-123", { database });
  const json = await exportJson(database, Date.UTC(2026, 11, 23));
  expect(json).not.toContain("sk-geheim-123");
  await importBackup(json, "REPLACE", { database });
  expect((await loadAiSettings({ database })).hasKey.OPENROUTER).toBe(true);
  expect(JSON.stringify(await database.safetyBackups.toArray())).not.toContain("sk-geheim-123");
});
