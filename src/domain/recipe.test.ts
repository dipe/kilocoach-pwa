import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { mealKcal } from "./composition";
import { parseFoodTable } from "./food";
import { type ParsedRecipe, type Recipe, candidatesOf, choicePrompt, dishText, itemsKcal, parseChoices, parseServings, parseRecipe, portionKcal, portionMeal, recipeLines, recipeOf, recipePrompt, recipeText, unusedLines } from "./recipe";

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
  const parsed = parseRecipe(ANSWER, lines.length)!;
  const chosen = ["Speisezwiebel roh", "Rind Gulasch (Bug) roh", "Rapsöl/Rüböl", "Speisesalz/Siedesalz/Tafelsalz", null, "Couscous (Hartweizen) roh"];
  return { ...recipeOf(parsed, lines, chosen.map((n) => foods.find((f) => f.name === n) ?? null)), name: "Gulasch" };
};

describe("Lebensmittel zuordnen", () => {
  const parsed = (names: string[], kcalPer100g = 100): ParsedRecipe => ({ name: "", servings: 4, items: [{ line: 0, names, grams: 10, kcalPer100g }] });
  const named = (name: string) => foods.find((f) => f.name === name)!;

  it("die KI bekommt Zeile, Bezeichnungen und Einträge", () => {
    const own = parsed(["Paprika roh"]);
    const prompt = choicePrompt(own, ["* 2 rote Paprikaschoten "], candidatesOf(own, ["* 2 rote Paprikaschoten "], foods));
    expect(prompt).toContain("\nZutat 1: 2 rote Paprikaschoten → Paprika roh\n");
    expect(prompt).toContain("\nG543100 Gemüsepaprika rot, roh, 36 kcal");
  });

  it("nur angebotene Codes zählen", () => {
    const candidates = [[named("Gemüsepaprika rot, roh")], [named("Couscous (Hartweizen) roh")], [named("Meersalz")]];
    expect(parseChoices('{"1":"G543100","2":"G543100","3":null}', candidates)).toEqual([candidates[0]![0], null, null]);
    for (const bad of ["", "kein JSON", "{}", '{"items":[]}']) expect(parseChoices(bad, candidates)).toBeNull();
  });

  it("BLS-Wert, sonst der Wert der KI", () => {
    const resolve = (kcal: number, choice: string | null) => recipeOf(parsed(["X"], kcal), ["x"], [choice === null ? null : named(choice)]).items[0];
    expect(resolve(21, "Gemüsepaprika rot, roh")).toMatchObject({ name: "Gemüsepaprika rot, roh", kcalPer100g: 36, source: "BLS", blsCode: "G543100" });
    // Die KI schätzt Pinkel viel zu hoch; der BLS gilt trotzdem.
    expect(resolve(450, "Bremer Pinkel (Grützwurst)")).toMatchObject({ kcalPer100g: 123, source: "BLS" });
    expect(resolve(6, "Hühner Bouillon/Brühe/Suppe (Brühwürfel, Pulver)")).toMatchObject({ name: "X", kcalPer100g: 6, source: "AI", blsCode: null });
    expect(resolve(100, null)).toMatchObject({ name: "X", source: "AI" });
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
    expect(text).toMatch(/\n\* 1500 g Butter \[10\.500 kcal\]\n\nKilocoach: gesamt 11\.\d{3} kcal, pro Portion 2\.\d{3} kcal \(4 Portionen\)$/);
    expect(recipeLines(text)).toEqual([...r.lines, "* 1500 g Butter"]);
    expect(recipeText({ ...r, servings: null })).toMatch(/kcal$/);
    // Eigene eckige Klammern bleiben.
    expect(recipeLines("\n2 Eier [Bio]\r\n\n")).toEqual(["2 Eier [Bio]"]);
  });

  it("Zutatenliste eines Gerichts, wieder einfügbar", () => {
    const { components } = portionMeal("Gulasch", recipe().items, 4);
    const text = dishText("Gulasch", components, 300, 4);
    expect(text).toMatch(/^Gulasch\nZutaten für 4 Portionen:\n\* 200 g Speisezwiebel roh \[68 kcal\]\n\* 500 g Rind Gulasch \(Bug\) roh \[640 kcal\]\n/);
    expect(text).toContain("* 4 g Harissa [4 kcal, geschätzt]\n");
    // Von Hand eingetragene kcal gelten auch in der Summe.
    expect(text).toMatch(/\n\nKilocoach: gesamt 1\.200 kcal, pro Portion 300 kcal \(4 Portionen\)$/);
    const lines = recipeLines(text);
    expect(lines.slice(0, 3)).toEqual(["Gulasch", "Zutaten für 4 Portionen:", "* 200 g Speisezwiebel roh"]);
    expect(lines.at(-1)).toBe("* 100 g Couscous (Hartweizen) roh");
    expect(dishText("A", [], 100, 1)).toContain("Zutaten für 1 Portion:");
  });

  it("Eingabe der Portionen", () => expect([" 4 ", "50", "0", "51", "2,5", "", "vier"].map(parseServings)).toEqual([4, 50, null, null, null, null, null]));

  it("nennt Zeilen ohne Zutat", () => expect(unusedLines(recipe())).toEqual(["Zutaten für 4 Personen:"]));
});
