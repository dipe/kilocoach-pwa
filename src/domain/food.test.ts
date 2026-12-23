// Portiert aus FoodMatchTest und FoodCatalogTest (Suche); dazu Stichproben in der echten BLS-Tabelle.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DRINK_GROUPS, type FoodItem, indexFood, normalizeFoodName, parseFoodTable, searchFood } from "./food";

const index = (...items: [string, string, number?][]) => items.map(([code, name, kcalPer100g = 1]): FoodItem => ({ code, name, kcalPer100g })).map(indexFood);
const fixture = index(["A1", "Spaghetti, roh", 350], ["A2", "Spaghetti, gekocht", 150], ["A3", "Spaghetti Bolognese, Gericht", 130], ["A4", "Bolognese-Soße", 110], ["A5", "Käse, Parmesan", 390], ["A6", "Rapsöl", 884]);
const names = (foods: ReturnType<typeof index>, query: string, options = {}) => searchFood(foods, query, options).map((f) => f.name);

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
    expect(searchFood(index(["B", "X"], ["A", "X"]), "x").map((f) => f.code)).toEqual(["A", "B"]);
  });
  it("nur Getränkegruppen", () => {
    const foods = index(["P546000", "Eierlikör"], ["N100000", "Eistee"], ["C100000", "Eierkuchen"], ["H100000", "Käse, Gouda"]);
    expect(names(foods, "eier", { groups: DRINK_GROUPS })).toEqual(["Eierlikör"]);
    expect(names(foods, "ei", { groups: DRINK_GROUPS }).sort()).toEqual(["Eierlikör", "Eistee"]);
    expect(names(foods, "ei")).toHaveLength(3);
    expect(names(foods, "Käse", { groups: DRINK_GROUPS })).toEqual([]);
  });
  it("höchstens 200 Treffer", () => {
    const foods = index(...Array.from({ length: 205 }, (_, i): [string, string] => [`B${i}`, `Brot ${i}`]));
    expect(names(foods, "brot")).toHaveLength(200);
  });
});

it("die mitgelieferte BLS-Tabelle ist vollständig lesbar", () => {
  const foods = parseFoodTable(readFileSync("public/bls_4_0.tsv", "utf8"));
  expect(foods).toHaveLength(7140);
  expect(new Set(foods.map((f) => f.code)).size).toBe(7140);
  expect(foods.every((f) => f.kcalPer100g >= 0 && f.kcalPer100g <= 900)).toBe(true);
  expect(names(foods, "Hafer Flocken")[0]).toBe("Hafer Flocken");
  expect(() => parseFoodTable("code\tname\tkcal\nA\tB")).toThrow();
});
