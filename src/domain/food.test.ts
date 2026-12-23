// Portiert aus FoodMatchTest und FoodCatalogTest (Suche); dazu Stichproben in der echten BLS-Tabelle.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { type FoodItem, indexFood, isDrink, normalizeFoodName, parseFoodTable, searchFood } from "./food";

const index = (...items: [string, string, number?][]) => items.map(([code, name, kcalPer100g = 1]): FoodItem => ({ code, name, kcalPer100g })).map(indexFood);
const fixture = index(["A1", "Spaghetti, roh", 350], ["A2", "Spaghetti, gekocht", 150], ["A3", "Spaghetti Bolognese, Gericht", 130], ["A4", "Bolognese-Soße", 110], ["A5", "Käse, Parmesan", 390], ["A6", "Rapsöl", 884]);
const names = (foods: ReturnType<typeof index>, query: string, options = {}) => searchFood(foods, query, options).foods.map((f) => f.name);

it("Normalisierung", () => {
  expect(normalizeFoodName("  Käse,  SPAGHETTI-2 ß ")).toBe("kaese spaghetti 2 ss");
  expect(normalizeFoodName(" ,- ")).toBe("");
});

describe("Suche", () => {
  it("zubereitet vor roh, Teilwörter, Umlaute, Bindestrich", () => {
    expect(names(fixture, "spag")).toEqual(["Spaghetti, gekocht", "Spaghetti, roh", "Spaghetti Bolognese, Gericht"]);
    expect(names(fixture, "spag", { limit: 1 })).toHaveLength(1);
    expect(names(fixture, "Kaese")).toEqual(["Käse, Parmesan"]);
    expect(names(fixture, "rapsoel")).toEqual(["Rapsöl"]);
    expect(names(fixture, "Bolognese Soße")).toEqual(["Bolognese-Soße"]);
    for (const q of ["Tofu", " ", '"*', "Spaghetti Tofu"]) expect(names(fixture, q)).toEqual([]);
  });
  it("ganzes Wort und Namensanfang zuerst; bei Gleichstand der Code", () => {
    const foods = index(["1", "Butterreis"], ["2", "Couscous mit Butter"], ["3", "Butter mild gesäuert"], ["4", "Reiskroketten mit Parmesan"], ["5", "Parmesan mind. 30 % Fett i. Tr."]);
    expect(names(foods, "Butter")[0]).toBe("Butter mild gesäuert");
    expect(names(foods, "Parmesan")[0]).toBe("Parmesan mind. 30 % Fett i. Tr.");
    expect(searchFood(index(["B", "X"], ["A", "X"]), "x").foods.map((f) => f.code)).toEqual(["A", "B"]);
  });
  it("nur Getränkegruppen", () => {
    const foods = index(["P546000", "Eierlikör"], ["N100000", "Eistee"], ["C100000", "Eierkuchen"], ["H100000", "Käse, Gouda"]);
    expect(names(foods, "eier", { only: isDrink })).toEqual(["Eierlikör"]);
    expect(names(foods, "ei", { only: isDrink }).sort()).toEqual(["Eierlikör", "Eistee"]);
    expect(names(foods, "ei")).toHaveLength(3);
    expect(names(foods, "Käse", { only: isDrink })).toEqual([]);
  });
  it("höchstens 200 Treffer", () => {
    const foods = index(...Array.from({ length: 205 }, (_, i): [string, string] => [`B${i}`, `Brot ${i}`]));
    expect(names(foods, "brot")).toHaveLength(200);
  });
});

const bls = parseFoodTable(readFileSync("public/bls_4_0.tsv", "utf8"));

describe("Erweiterungen gegenüber dem Original", () => {
  it("Wortteile nach Wortanfängen, das Wortende vor der Mitte; kurze Suchwörter nur am Anfang", () => {
    const foods = index(["1", "Birnensaftschorle"], ["2", "Weinschorlenmix"], ["3", "Schorlebier"], ["4", "Wein-Schorle"]);
    expect(names(foods, "schorle")).toEqual(["Wein-Schorle", "Schorlebier", "Birnensaftschorle", "Weinschorlenmix"]);
    expect(names(foods, "le")).toEqual([]);
    expect(names(bls, "Apfel Saft")[0]).toBe("Apfelsaft");
    expect(names(bls, "Schorle")).toContain("Fruchtsaftschorle Orange");
  });
  it("zusammen und getrennt geschrieben", () => {
    expect(names(bls, "Haferflocken")[0]).toBe("Hafer Flocken");
    expect(names(bls, "Weizenmehl")).toContain("Weizen Mehl, Type 405");
  });
  it.each([["Kartofel", /^Kartoffel\b/], ["Joghrut", /^Joghurt\b/], ["Tomte", /^Tomate /], ["Zuchini", /^Zucchini /], ["Rindfleish", /^Rindfleisch /], ["Mayonäse", /^Mayonnaise\b/]])(
    "Tippfehler %s", (query, expected) => {
      const { foods, similar } = searchFood(bls, query);
      expect(similar).toBe(true);
      expect(foods[0]!.name).toMatch(expected);
    });
  it("ähnliche Schreibweisen nur ohne genauen Treffer, nicht bei kurzen Wörtern", () => {
    const foods = index(["1", "Tomate roh"], ["2", "Tomte"]);
    expect(searchFood(foods, "Tomte")).toMatchObject({ similar: false, foods: [{ name: "Tomte" }] });
    expect(searchFood(foods, "roe")).toEqual({ foods: [], similar: false });
    expect(searchFood(foods, "Schraubenzieher")).toEqual({ foods: [], similar: false });
  });
  it("Getränke-Katalog mit Säften, Milch und Pflanzendrinks, ohne Speisen", () => {
    const drinks = new Set(bls.filter(isDrink).map((f) => f.name));
    for (const name of ["Apfelsaft", "Orangennektar", "Gemüsesaft aus Tomate, mit Salz", "Buttermilch", "H-Milch fettarm, 1,5 % Fett, ultrahocherhitzt", "Haferdrink ungesüßt", "Fruchtsaftschorle Orange"]) expect(drinks).toContain(name);
    for (const name of ["Birne in Fruchtsaft, Konserve, abgetropft", "Kondensmilch 10 % Fett", "Vollmilchpulver", "Milchreis gesüßt, mit Sojadrink", "Salzlakenkäse aus Kuhmilch, Hirtenkäse, mind. 45 % Fett i. Tr."]) expect(drinks).not.toContain(name);
  });
});

it("die mitgelieferte BLS-Tabelle ist vollständig lesbar", () => {
  const foods = bls;
  expect(foods).toHaveLength(7140);
  expect(new Set(foods.map((f) => f.code)).size).toBe(7140);
  expect(foods.every((f) => f.kcalPer100g >= 0 && f.kcalPer100g <= 900)).toBe(true);
  expect(names(foods, "Hafer Flocken")[0]).toBe("Hafer Flocken");
  expect(() => parseFoodTable("code\tname\tkcal\nA\tB")).toThrow();
});
