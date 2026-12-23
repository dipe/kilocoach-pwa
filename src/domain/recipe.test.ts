import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { mealKcal } from "./composition";
import { parseFoodTable } from "./food";
import { type Recipe, itemsKcal, parseRecipe, portionKcal, portionMeal, recipeLines, recipeOf, recipePrompt, recipeText, resolveFood, unusedLines } from "./recipe";

const foods = parseFoodTable(readFileSync("public/bls_4_0.tsv", "utf8"));
const TEXT = "Zutaten für 4 Personen:\n\n* 1 Gemüsezwiebel \n* 500 g Rindergulasch\n* 2 EL Öl\n* Salz und Harissa\n* 100 g Couscous";
const item = (line: number, names: string[], grams: unknown, kcalPer100g: unknown) => ({ line, names, grams, kcalPer100g });
const ANSWER = JSON.stringify({
  name: "", servings: 4, items: [
    item(3, ["Speisezwiebel roh", "Zwiebel roh"], 200, 30), item(4, ["Rind Gulasch roh"], 500, 130), item(5, ["Rapsöl"], 20, 900),
    item(6, ["Speisesalz"], 4, 0), item(6, ["Harissa"], "3 g", 100), item(7, ["Couscous roh"], 100, 350),
  ],
});
const recipe = (): Recipe => {
  const lines = recipeLines(TEXT);
  return { ...recipeOf(parseRecipe(ANSWER, lines.length)!, lines, foods), name: "Gulasch" };
};

describe("Lebensmittel zuordnen", () => {
  it.each([
    [["Rind Gulasch roh"], 130, "Rind Gulasch (Bug) roh", 128],
    [["Karotte roh"], 40, "Karotte/Möhre, roh", 40],
    [["Aprikose getrocknet"], 240, "Aprikose getrocknet", 216],
    [["Couscous roh"], 350, "Couscous (Hartweizen) roh", 350],
    [["Tomate Konserve"], 22, "Tomate Konserve", 19],
    [["Gibtesnicht", "Rapsöl"], 880, "Rapsöl/Rüböl", 900],
  ])("%s", (names, kcalPer100g, name, kcal) => expect(resolveFood({ names, kcalPer100g }, foods)).toMatchObject({ name, kcalPer100g: kcal, source: "BLS" }));

  it("verwirft Treffer mit ganz anderem Brennwert", () => {
    // „Öl“ träfe sonst „Sambal Oelek“ (55 kcal), „Couscous“ den gekochten (156 kcal).
    expect(resolveFood({ names: ["Öl"], kcalPer100g: 900 }, foods).name).not.toContain("Sambal");
    expect(resolveFood({ names: ["Couscous"], kcalPer100g: 350 }, foods).kcalPer100g).toBe(350);
    expect(resolveFood({ names: ["Harissa"], kcalPer100g: 100 }, foods)).toEqual({ name: "Harissa", kcalPer100g: 100, source: "AI", blsCode: null });
  });
});

describe("Antwort der KI", () => {
  it("Zeilen, Portionen, Gramm; Unbrauchbares fällt weg", () => {
    const answer = { name: " Suppe ", servings: "4", items: [item(1, ["A"], "12,4 g", 100), item(9, ["B"], 10, 100), item(1, [], 10, 100), item(1, ["C"], 0, 100), item(1, ["D"], 10, 950), item(1, ["E"], 0.3, 10), null] };
    expect(parseRecipe(`Hier: ${JSON.stringify(answer)}`, 2)).toEqual({
      name: "Suppe", servings: 4, items: [{ line: 0, names: ["A"], grams: 12, kcalPer100g: 100 }, { line: 0, names: ["E"], grams: 1, kcalPer100g: 10 }],
    });
    for (const servings of [null, 0, 2.5, 51]) expect(parseRecipe(JSON.stringify({ servings, items: [item(1, ["A"], 1, 1)] }), 1)!.servings).toBeNull();
    for (const bad of ["", "kein JSON", '{"items":[]}', '{"servings":4}', '{"items":[{"line":1}]}']) expect(parseRecipe(bad, 1)).toBeNull();
  });
  it("die Zeilen sind ab 1 nummeriert", () => expect(recipePrompt(["a", "b"])).toMatch(/Rezept:\n1: a\n2: b$/));
});

describe("Rechnen und Text", () => {
  it("gesamt und pro Portion", () => {
    const r = recipe();
    const onion = r.items[0]!.kcalPer100g;
    expect(itemsKcal(r.items)).toBe(Math.round(2 * onion + 640 + 180 + 3 + 350));
    const meal = portionMeal("Gulasch", r.items, 4);
    expect(meal.components.map((c) => c.grams)).toEqual([50, 125, 5, 1, 1, 25]);
    expect(meal).toMatchObject({ totalGrams: 207, editable: true, baseline: { totalGrams: 207 } });
    expect(portionKcal(r.items, 4)).toBe(mealKcal(meal));
    expect(Math.abs(portionKcal(r.items, 4) - itemsKcal(r.items) / 4)).toBeLessThan(2);
  });

  it("ergänzter Text lässt sich wieder einfügen", () => {
    const r = recipe();
    r.items.push({ id: "x", line: null, name: "Butter", grams: 1500, kcalPer100g: 700, source: "USER", blsCode: null });
    const text = recipeText(r);
    expect(text).toContain("* 500 g Rindergulasch [500 g, 640 kcal]\n* 2 EL Öl [20 g, 180 kcal]\n* Salz und Harissa [7 g, 3 kcal, geschätzt]\n");
    expect(text).toMatch(/\n\* Butter \[1\.500 g, 10\.500 kcal\]\n\nKilocoach: gesamt 11\.\d{3} kcal, pro Portion 2\.\d{3} kcal \(4 Portionen\)$/);
    expect(recipeLines(text)).toEqual([...r.lines, "* Butter"]);
    expect(recipeText({ ...r, servings: null })).toMatch(/kcal$/);
    // Eigene eckige Klammern bleiben.
    expect(recipeLines("\n2 Eier [Bio]\r\n\n")).toEqual(["2 Eier [Bio]"]);
  });

  it("nennt Zeilen ohne Zutat", () => expect(unusedLines(recipe())).toEqual(["Zutaten für 4 Personen:"]));
});
