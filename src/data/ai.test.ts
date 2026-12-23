// Portiert aus OpenRouterEstimatorTest, GeminiEstimatorTest und ActiveModelEstimatorTest.
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_AI_MODELS, type AiModel } from "../domain/aiModels";
import { indexFood } from "../domain/food";
import { analyzeRecipe, deleteApiKey, deleteModel, estimatePhoto, loadAiSettings, saveApiKey, saveNewModel, setActiveModel } from "./ai";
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

it("Fehler nennen Status und Meldung des Anbieters, aber nie den Key", async () => {
  await saveApiKey("OPENROUTER", "geheim-123", { database });
  const detail = async (body: string, status = 200) => {
    answer(body, status);
    const r = await estimatePhoto("AQID", { database });
    return r.kind === "FAILURE" ? r.detail : r.kind;
  };
  const error = (e: object) => JSON.stringify({ error: e });
  expect(await detail("", 503)).toBe("Status 503");
  expect(await detail("<html>Bad Gateway</html>", 502)).toBe("Status 502");
  expect(await detail("upstream\n timeout", 504)).toBe("Status 504: upstream timeout");
  expect(await detail(error({ code: 404, message: "No endpoints found" }), 404)).toBe("Status 404: No endpoints found");
  expect(await detail(error({ code: 429, message: "Provider returned error", metadata: { raw: "rate-limited upstream" } })))
    .toBe("Status 429: Provider returned error – rate-limited upstream");
  expect(await detail(error({ message: "Key geheim-123 und sk-or-v1-abcdef123 und AIzaSyABCDEF ungültig" }), 401)).toBe("Status 401: Key ••• und ••• und ••• ungültig");
  // Der Key darf auch dann nicht durchscheinen, wenn die Kürzung ihn träfe.
  const long = (await detail(error({ message: "x".repeat(295) + "geheim-123" }), 500))!;
  expect(long).toMatch(/^Status 500: x+••• …$|^Status 500: x+•••$/);
  expect(await detail("null", 500)).toBe("Status 500");
  expect(await detail(JSON.stringify({ choices: [{ finish_reason: "length", message: { content: "Das ist" } }] }))).toBe("Ende: length. Antwort: Das ist");
  expect(await detail("{}")).toBeUndefined();
});

it("Zeitüberschreitung und Abbruch beenden die Anfrage", async () => {
  await saveApiKey("OPENROUTER", "k", { database });
  vi.stubGlobal("fetch", (_: string, init: RequestInit) => new Promise((_resolve, reject) => {
    if (init.signal!.aborted) reject(new Error("abgebrochen"));
    init.signal!.addEventListener("abort", () => reject(new Error("abgebrochen")));
  }));
  expect(await estimatePhoto("AQID", { database, timeoutMs: 10 })).toEqual({ kind: "FAILURE", failure: "NETWORK", detail: "Keine Antwort nach 0 Sekunden" });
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

describe("Rezept", () => {
  const OIL = indexFood({ code: "Q180000", name: "Rapsöl/Rüböl", kcalPer100g: 900 });
  const read = JSON.stringify({ name: "", servings: 2, items: [{ line: 1, names: ["Rapsöl"], grams: 20, kcalPer100g: 880 }] });
  const recipe = (own: object) => ({ kind: "SUCCESS", recipe: { name: "", servings: 2, lines: ["2 EL Öl"], items: [{ id: "r0", line: 0, grams: 20, ...own }] } });
  const answers = (...responses: { status?: number; body: string }[]) => {
    const mock = vi.fn<typeof fetch>();
    for (const { status = 200, body } of responses) mock.mockResolvedValueOnce(new Response(body, { status }));
    vi.stubGlobal("fetch", mock);
    return mock;
  };
  const bodyOf = (mock: ReturnType<typeof answers>, n: number) => String(mock.mock.calls[n]![1]!.body);

  it("liest die Zutaten, dann wählt die KI aus BLS-Einträgen; nur Text, Key nur im Kopf", async () => {
    for (const [provider, model, wrap] of [["OPENROUTER", OR, openRouter], ["GEMINI", GEM, gemini]] as const) {
      await saveApiKey(provider, "geheim-1", { database });
      await setActiveModel(model, { database });
      const mock = answers({ body: wrap(read) }, { body: wrap('{"1":"Q180000"}') });
      expect(await analyzeRecipe(["2 EL Öl"], [OIL], { database })).toEqual(recipe({ name: OIL.name, kcalPer100g: 900, source: "BLS", blsCode: OIL.code }));
      expect(mock).toHaveBeenCalledTimes(2);
      expect(bodyOf(mock, 0)).toContain("1: 2 EL Öl");
      expect(bodyOf(mock, 1)).toContain("Q180000 Rapsöl/Rüböl, 900 kcal");
      for (const n of [0, 1]) expect(bodyOf(mock, n)).not.toMatch(/image|inline_data|geheim-1/);
    }
  });

  it("ohne Nährwerttabelle gelten die Werte der KI", async () => {
    await saveApiKey("GEMINI", "geheim-1", { database });
    await setActiveModel(GEM, { database });
    const mock = answers({ body: gemini(read) });
    expect(await analyzeRecipe(["2 EL Öl"], [], { database })).toEqual(recipe({ name: "Rapsöl", kcalPer100g: 880, source: "AI", blsCode: null }));
    expect(mock).toHaveBeenCalledTimes(1);
  });

  it("ein Fehler in einem der beiden Schritte ist ein Fehler", async () => {
    await saveApiKey("GEMINI", "geheim-1", { database });
    await setActiveModel(GEM, { database });
    answers({ body: gemini('{"items":[]}') });
    expect(await analyzeRecipe(["Hallo"], [OIL], { database })).toMatchObject({ kind: "FAILURE", failure: "INVALID_RESPONSE" });
    answers({ body: gemini(read) }, { status: 429, body: "{}" });
    expect(await analyzeRecipe(["2 EL Öl"], [OIL], { database })).toMatchObject({ kind: "FAILURE", failure: "RATE_LIMITED" });
    answers({ body: gemini(read) }, { body: gemini("{}") });
    expect(await analyzeRecipe(["2 EL Öl"], [OIL], { database })).toMatchObject({ kind: "FAILURE", failure: "INVALID_RESPONSE" });
  });
});
