// Portiert aus EstimateJsonParserTest, FoodMatchTest (strenger Abgleich), ImagePreparerTest und AiModelsStateTest.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { type AiModel, DEFAULT_AI_MODELS, activateModel, addModel, readModels, removeModel } from "./aiModels";
import { mealKcal } from "./composition";
import { mealFromEstimate, parseEstimate, scaledSize } from "./estimate";
import { bestMatch, indexFood, parseFoodTable, searchFood } from "./food";

const comp = (name: string, grams: unknown, kcalPer100g: unknown) => ({ name, grams, kcalPer100g });
const meal = (...components: object[]) => JSON.stringify({ name: "M", components });
const bolognese = JSON.stringify({
  name: "Spaghetti Bolognese", components: [comp("Spaghetti, gekocht", 250, 150), comp("Bolognese-Soße", 150, 110), comp("Parmesan", 10, 390)],
});

describe("Antwort der KI", () => {
  it("Bestandteile, auch mit Text drumherum", () => {
    for (const text of [bolognese, `Ergebnis: ${bolognese} Guten Appetit {`, `{kaputt} ${bolognese}`]) {
      const e = parseEstimate(text)!;
      expect(e).toMatchObject({ name: "Spaghetti Bolognese", fallbackKcal: null });
      expect(mealFromEstimate(e, [])).toMatchObject({ totalGrams: 410, editable: true });
      expect(mealKcal(mealFromEstimate(e, []))).toBe(579);
    }
  });
  it("Zahlen als Text, ungültige und zu viele Bestandteile", () => {
    expect(parseEstimate(meal(comp("A", "250 g", "150 kcal")))!.components).toEqual([comp("A", 250, 150)]);
    expect(parseEstimate(meal(comp("A", 0, 100), comp("B", 100, 100)))!.components.map((c) => c.name)).toEqual(["B"]);
    const many = parseEstimate(meal(...Array.from({ length: 16 }, (_, i) => comp(`K${i}`, 10, 100))))!.components;
    expect([many.length, many.at(-1)!.name]).toEqual([15, "K14"]);
  });
  it("Grenzen der Summe", () => {
    expect(parseEstimate(meal(comp("A", 1600, 10), comp("B", 1600, 10)))).toBeNull();
    expect(parseEstimate(meal(comp("A", 1000, 600), comp("B", 100, 0)))).toBeNull();
    expect(parseEstimate(meal(comp("A", 0, 100), comp("B", 100, 901)))).toBeNull();
  });
  it("nur Name und kcal", () => {
    const e = parseEstimate('Hier: ```json\n{"name":"Salat","kcal":"320 kcal"}\n```')!;
    expect(e).toEqual({ name: "Salat", components: [], fallbackKcal: 320 });
    expect(mealKcal(mealFromEstimate(e, []))).toBe(320);
    expect(mealFromEstimate(e, []).editable).toBe(false);
    expect(parseEstimate('{"name":"Brot","kcal":249.6}')!.fallbackKcal).toBe(250);
    expect(parseEstimate('{"name":"Sehr groß","kcal":6000}')).toBeNull();
    expect(parseEstimate('{"name":"X","kcal":-5}')).toBeNull();
    expect(parseEstimate('{"name":"Erst","kcal":100} und {"name":"Zweit","kcal":200}')!.name).toBe("Erst");
  });
  it("Unbrauchbares", () => {
    for (const text of ['{"kcal":300}', '{"name":"  ","kcal":300}', "kein JSON", "", '{"name":"Leer","components":[]}', meal(comp("A", 0, 1))]) expect(parseEstimate(text)).toBeNull();
  });
});

describe("Strenger Abgleich mit dem BLS", () => {
  const foods = (...names: string[]) => names.map((name, i) => indexFood({ code: String(i + 1), name, kcalPer100g: 100 + i }));
  const match = (list: ReturnType<typeof foods>, name: string) => bestMatch(list, name)?.name ?? null;
  it("Rangfolge", () => {
    const f = foods("Spaghetti, roh", "Spaghetti, gekocht", "Spaghetti Bolognese, Gericht", "Bolognese-Soße", "Käse, Parmesan", "Rapsöl");
    expect(match(f, "Spaghetti, gekocht")).toBe("Spaghetti, gekocht");
    expect(match(f, "Spaghetti")).toBe("Spaghetti, gekocht");
    expect(match(f, "Parmesan")).toBe("Käse, Parmesan");
    expect(match(f, "Bolognese Soße")).toBe("Bolognese-Soße");
    expect(match(f, "kaese")).toBe("Käse, Parmesan");
    for (const none of ["Tofu", " ", "Spaghetti Tofu"]) expect(match(f, none)).toBeNull();
  });
  it("keine Beilagen", () => {
    const f = foods("Bohnen weiß, in Tomatensoße, Konserve", "Vollkornbrot mit Quark", "Kartoffeln gekocht, mit Kräuterquark");
    expect(match(f, "Tomatensoße")).toBeNull();
    expect(match(f, "Quark")).toBeNull();
    expect(match(f, "Bohnen")).toBe("Bohnen weiß, in Tomatensoße, Konserve");
    expect(match(f, "Kartoffeln gekocht")).toBe("Kartoffeln gekocht, mit Kräuterquark");
    // Die Suche von Hand zeigt beide, auch den „Kräuterquark“ (im Original nur den ersten).
    expect(searchFood(f, "Quark").foods).toHaveLength(2);
  });
  it("keine anderen Lebensmittel im selben Wort", () => {
    const f = foods("Haferflocken-Nussplätzchen", "Vollmilchpulver", "Butterreis", "Hafer Flocken");
    expect(match(f, "Hafer Flocken")).toBe("Hafer Flocken");
    expect(match(f, "Haferflocken")).toBeNull();
    expect(match(f, "Vollmilch")).toBeNull();
    expect(match(f, "Butter")).toBe("Butterreis");
    expect(searchFood(f, "vollmi").foods).toHaveLength(1);
  });
  it("ersetzt nur den Brennwert, mit der echten Tabelle", () => {
    const bls = parseFoodTable(readFileSync("public/bls_4_0.tsv", "utf8"));
    const m = mealFromEstimate(parseEstimate(meal(comp("Hafer Flocken", 60, 370), comp("Einhornkekse", 20, 480)))!, bls);
    expect(m.components).toEqual([
      { id: "c0", name: "Hafer Flocken", grams: 60, locked: false, kcalPer100g: 348, source: "BLS", blsCode: "C133000" },
      { id: "c1", name: "Einhornkekse", grams: 20, locked: false, kcalPer100g: 480, source: "AI", blsCode: null },
    ]);
    expect(m.baseline).toEqual({ components: m.components, totalGrams: 80 });
  });
});

it("Bildgröße", () => {
  expect(scaledSize(4000, 3000)).toEqual({ width: 1024, height: 768 });
  expect(scaledSize(3000, 4000)).toEqual({ width: 768, height: 1024 });
  expect(scaledSize(800, 600)).toEqual({ width: 800, height: 600 });
  expect(scaledSize(5000, 1)).toEqual({ width: 1024, height: 1 });
});

describe("Modellliste", () => {
  const start = DEFAULT_AI_MODELS;
  const [or, gem] = start.models as [AiModel, AiModel];
  it("hinzufügen", () => {
    const added = addModel(start, { provider: "GEMINI", modelId: "  gemini-x  " })!;
    expect(added.models.map((m) => m.modelId)).toEqual([or.modelId, gem.modelId, "gemini-x"]);
    expect(addModel(added, { provider: "GEMINI", modelId: "gemini-x" })).toBeNull();
    expect(addModel(start, { provider: "GEMINI", modelId: "   " })).toBeNull();
    expect(addModel(start, { provider: "GEMINI", modelId: or.modelId })!.models).toHaveLength(3);
  });
  it("löschen und wählen", () => {
    expect(removeModel(activateModel(start, gem)!, gem)).toEqual({ models: [or], active: or });
    expect(removeModel(start, or)!.active).toEqual(gem);
    expect(removeModel(start, gem)!.active).toEqual(or);
    expect(removeModel(removeModel(start, gem)!, or)).toBeNull();
    expect(activateModel(start, { provider: "GEMINI", modelId: "x" })).toBeNull();
  });
  it("Unlesbares ergibt die Startliste", () => {
    for (const v of [undefined, null, {}, { models: [] }, { models: [{ provider: "X", modelId: "y" }] }]) expect(readModels(v)).toEqual(start);
    expect(readModels({ models: [gem], active: or })).toEqual({ models: [gem], active: gem });
  });
});
