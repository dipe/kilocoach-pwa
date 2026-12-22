// Portiert aus IntakeTest, DishTest, DishSplitTest, DrinksTest, DrinkTapCountsTest und OriginIcon.
import { describe, expect, it } from "vitest";
import {
  addLiters, addTap, drinkKcal, drinkRows, formatLiters, formatMl, normalizeTaps, originOf, sanitizeAmounts, splitDishes, validateDrinkType, validateIntake,
} from "./intake";
import type { Dish, IntakeEntry } from "./model";
import { DRINK_TYPE_SEEDS } from "./seeds";
import { parseDate } from "./time";

const at = "2026-06-01T00:00:00.000Z";
const dish = (id: string, name: string, favorite = false): Dish => ({ id, updatedAt: at, name, kcal: 100, origin: "MANUAL", favorite });
const entry = (more: Partial<IntakeEntry>): IntakeEntry =>
  ({ id: "e", updatedAt: at, logicalDate: parseDate("2026-06-08"), timestamp: at, name: "X", kcal: 100, source: "MANUAL", ...more });

describe("Eintrag prüfen", () => {
  it("gültig, Name getrimmt", () => {
    expect(validateIntake("Quesadilla", "700")).toEqual({ input: { name: "Quesadilla", kcal: 700 }, errors: null });
    expect(validateIntake("  Apfel  ", " 95 ").input).toEqual({ name: "Apfel", kcal: 95 });
  });
  it("Name: Pflicht, höchstens 60 Zeichen", () => {
    expect(validateIntake("   ", "10").errors).toEqual({ name: "REQUIRED" });
    expect(validateIntake("a".repeat(60), "10").errors).toBeNull();
    expect(validateIntake("a".repeat(61), "10").errors).toEqual({ name: "TOO_LONG" });
  });
  it.each([
    ["0", "OUT_OF_RANGE"], ["-5", "OUT_OF_RANGE"], ["5000", undefined], ["1", undefined], ["5001", "OUT_OF_RANGE"],
    ["700,5", "INVALID"], ["700.5", "INVALID"], ["abc", "INVALID"], ["99999999999", "INVALID"], [" ", "REQUIRED"],
  ])("kcal %j → %s", (text, error) => {
    expect(validateIntake("Apfel", text).errors?.kcal).toBe(error);
  });
  it("Fehler je Feld", () => expect(validateIntake("", "x").errors).toEqual({ name: "REQUIRED", kcal: "INVALID" }));
});

describe("Gerichte", () => {
  it("doppelter Name ohne Groß-/Kleinschreibung, eigener Name erlaubt", () => {
    const all = [dish("1", "Pizza"), dish("2", "Salat")];
    expect(validateIntake("PIZZA", "700", all).errors).toEqual({ name: "DUPLICATE" });
    expect(validateIntake(" pizza ", "700", all).input).toBeNull();
    expect(validateIntake("pizza", "800", all, "1").input).toEqual({ name: "pizza", kcal: 800 });
    expect(validateIntake("Salat", "800", all, "1").errors).toEqual({ name: "DUPLICATE" });
  });
  it("Favoriten und übrige, sortiert; die Suche gilt nur für die übrigen", () => {
    const all = [dish("1", "birne"), dish("2", "Zwiebel", true), dish("3", "Apfel"), dish("4", "ananas", true), dish("5", "Käse")];
    const ids = (query?: string) => {
      const s = splitDishes(all, query);
      return [s.favorites.map((d) => d.id), s.others.map((d) => d.id)];
    };
    expect(ids()).toEqual([["4", "2"], ["3", "1", "5"]]);
    expect(ids(" EL")).toEqual([["4", "2"], ["3"]]);
    expect(ids("pF")).toEqual([["4", "2"], ["3"]]);
    expect(splitDishes([], "x")).toEqual({ favorites: [], others: [] });
  });
  it("Herkunftssymbol folgt dem Gericht, gelöschtes Gericht zeigt den Zettel", () => {
    const origins = new Map([["d", "PHOTO" as const]]);
    expect(originOf(entry({ source: "DISH", dishId: "d" }), origins)).toBe("PHOTO");
    expect(originOf(entry({ source: "DISH", dishId: "weg" }), origins)).toBe("MANUAL");
    expect(originOf(entry({ source: "BARCODE" }), origins)).toBe("BARCODE");
    expect(originOf(entry({ source: "DRINK" }), origins)).toBe("DRINK");
  });
});

describe("Getränke", () => {
  it.each([[0.5, 420, 210], [0.33, 430, 142], [0.2, 450, 90], [1.5, 400, 600], [0, 420, 0], [0.99, 430, 426]])("%d l × %d = %d kcal", (l, rate, kcal) => {
    expect(drinkKcal(l, rate)).toBe(kcal);
  });
  it("Mengen bereinigen und anzeigen", () => {
    expect(sanitizeAmounts([330, 20])).toEqual([20, 330]);
    expect(sanitizeAmounts([500, 999, 330])).toEqual([330, 500]);
    expect(sanitizeAmounts([999])).toEqual([200, 330, 500]);
    expect([330, 1000, 100, 20].map(formatMl)).toEqual(["0,33", "1", "0,1", "0,02"]);
    expect(formatLiters(1.25)).toBe("1,25");
    expect(formatLiters(10)).toBe("10");
  });
  it("Addieren ohne Gleitkomma-Reste, höchstens 10 l", () => {
    expect(addLiters(0, 330)).toBe(0.33);
    expect(addLiters(0.2, 330)).toBe(0.53);
    expect(addLiters(addLiters(0.33, 330), 330)).toBe(0.99);
    expect(addLiters(9.9, 330)).toBe(10);
    expect(addLiters(10, 100)).toBe(10);
  });
  it("Klickzähler", () => {
    expect(addTap({}, 500)).toEqual({ 500: 1 });
    expect(addTap({ 500: 2 }, 330)).toEqual({ 330: 1, 500: 2 });
    expect(addTap({ 500: 999 }, 500)).toEqual({ 500: 999 });
    expect(addTap({ 500: 1 }, 0)).toEqual({ 500: 1 });
    expect(normalizeTaps({ 500: 0, 330: -1, 0: 3, 200: 1000 })).toEqual({ 200: 999 });
  });
  it("Getränk prüfen", () => {
    const cola = DRINK_TYPE_SEEDS[0]!;
    const check = (name: string, kcal: string, ml: number[], ownId?: string) => validateDrinkType(name, kcal, new Set(ml), [cola], ownId);
    expect(check(" Spezi ", "400", [500, 200]).input).toEqual({ name: "Spezi", kcalPerLiter: 400, amountsMl: [200, 500] });
    expect(check("cola", "400", [500]).errors).toEqual({ name: "DUPLICATE" });
    expect(check("cola", "400", [500], cola.id).errors).toBeNull();
    expect(check(" ", "", []).errors).toEqual({ name: "REQUIRED", kcal: "REQUIRED", amounts: true });
    expect(check("x".repeat(61), "4,5", [250]).errors).toEqual({ name: "TOO_LONG", kcal: "INVALID", amounts: true });
    expect(check("A", "0", [500]).errors).toEqual({ kcal: "OUT_OF_RANGE" });
    expect(check("A", "9001", [500]).errors).toEqual({ kcal: "OUT_OF_RANGE" });
    expect(check("A", " 9000 ", [500]).input?.kcalPerLiter).toBe(9000);
    expect(check("A", "1", [500]).input?.kcalPerLiter).toBe(1);
  });
  it("Karten: Einträge und gewünschte Getränke, der Rest ist hinzufügbar", () => {
    const [cola, saft, bier] = DRINK_TYPE_SEEDS.map((t) => t.id) as [string, string, string];
    const beer = entry({ source: "DRINK", drinkTypeId: bier, name: "Bier", liters: 0.5, kcal: 215, drinkTaps: { 500: 1 } });
    const { rows, addable } = drinkRows(DRINK_TYPE_SEEDS, [entry({}), beer], [cola, bier, "gelöscht"]);
    expect(rows).toEqual([
      { typeId: bier, name: "Bier", kcal: 215, amountsMl: [330, 500], liters: 0.5, taps: { 500: 1 } },
      { typeId: cola, name: "Cola", kcal: 0, amountsMl: [330, 500, 1000], liters: 0, taps: {} },
    ]);
    expect(addable.map((t) => t.id)).toEqual([saft]);
    // Gelöschtes Getränk: Name aus dem Eintrag, keine Mengen-Knöpfe.
    expect(drinkRows([], [beer], []).rows[0]).toMatchObject({ name: "Bier", amountsMl: [] });
  });
});
