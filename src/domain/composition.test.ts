// Portiert aus MealCompositionTest, DistributionTest und PortionFactorsTest.
import { describe, expect, it } from "vitest";
import * as C from "./composition";

const factors = { small: 0.75, large: 1.25 };
const food = (name: string, kcalPer100g: number): C.Food => ({ name, kcalPer100g, source: "USER", blsCode: null });
const of = (...parts: [string, number, number][]) =>
  C.rebaseMeal(parts.reduce((m, [name, grams, kcal]) => C.addComponent(m, food(name, kcal), grams), C.emptyMeal("X")));
const [sp, sauce, parm, oil] = ["c0", "c1", "c2", "c3"] as const;
const a = of(["Spaghetti", 250, 150], ["Soße", 150, 110], ["Parmesan", 10, 390], ["Öl", 10, 884]);

const grams = (m: C.Meal) => {
  const g = m.components.map((c) => c.grams);
  expect(g.reduce((x, y) => x + y, 0)).toBe(m.totalGrams);
  return g;
};
const set = (m: C.Meal, id: string, g: number) => C.setComponentGrams(m, id, g).meal;
const t1 = set(a, sp, 200);

it("Verteilen: größte Reste, Gleichstand nach Reihenfolge", () => {
  expect(C.largestRemainder(10, [1, 1, 1])).toEqual([4, 3, 3]);
  expect(C.largestRemainder(0, [5, 5])).toEqual([0, 0]);
  expect(C.largestRemainder(9, [0, 0, 0])).toEqual([3, 3, 3]);
  expect(C.largestRemainder(7, [0, 0])).toEqual([4, 3]);
  expect(C.largestRemainder(220, [150, 10, 10])).toEqual([194, 13, 13]);
  expect(C.largestRemainder(5, [])).toEqual([]);
});

it("Portionsfaktoren rasten auf 0,05 ein", () => {
  expect(C.portionFactors({ portionFactorSmall: 0.73, portionFactorLarge: 1.26 })).toEqual({ small: 0.75, large: 1.25 });
});

describe("festes Gesamtgewicht", () => {
  it("Ausgangslage", () => {
    expect([a.totalGrams, C.mealKcal(a), a.portion]).toEqual([420, 667, "MEDIUM"]);
    expect(a.components.map(C.componentKcal)).toEqual([375, 165, 39, 88]);
  });
  it("eine Zutat ändern verteilt den Rest", () => {
    expect(grams(t1)).toEqual([200, 194, 13, 13]);
    expect([t1.components[0]!.locked, t1.totalGrams, C.mealKcal(t1)]).toEqual([true, 420, 679]);
  });
  it("kappt am Gesamtgewicht", () => {
    expect(C.maxGramsFor(t1, sauce)).toBe(220);
    const e = C.setComponentGrams(t1, sauce, 250);
    expect([grams(e.meal)[1], e.clampedTo]).toEqual([220, 220]);
    expect(C.setComponentGrams(t1, sauce, 100).clampedTo).toBeNull();
  });
  it("Gesamtgewicht ändern skaliert die freien", () => {
    const m = C.setTotalGrams(t1, 520);
    expect(grams(m)).toEqual([200, 282, 19, 19]);
    expect(m.portion).toBe("ADJUSTED");
    expect(grams(C.setTotalGrams(t1, 150))).toEqual([200, 0, 0, 0]);
  });
  it("sind alle gesperrt, wächst das Gesamtgewicht", () => {
    const m = set(set(set(set(a, sp, 250), sauce, 150), parm, 10), oil, 30);
    expect(grams(m)).toEqual([250, 150, 10, 30]);
    expect([m.totalGrams, C.mealKcal(m)]).toEqual([440, 844]);
    expect(C.totalEditable(m)).toBe(false);
    expect(C.setTotalGrams(m, 100)).toEqual(m);
  });
  it("Freigeben ändert nichts, die nächste Änderung verteilt wieder", () => {
    const m = C.toggleLock(t1, sp);
    expect(grams(m)).toEqual(grams(t1));
    expect(grams(set(m, sauce, 100))).toEqual([283, 100, 19, 18]);
  });
  it("hinzufügen und entfernen", () => {
    const m = C.addComponent(a, food("Butter", 741), 10);
    expect([m.totalGrams, m.components.at(-1)!.locked, C.mealKcal(m)]).toEqual([430, true, 742]);
    expect(grams(C.removeComponent(m, m.components.at(-1)!.id))).toEqual(grams(a));
    const one = of(["a", 100, 100]);
    expect(C.removeComponent(one, "c0")).toEqual(one);
    expect(C.addComponent(C.removeComponent(a, sauce), food("neu", 1), 1).components.map((c) => c.id)).toEqual(["c0", "c2", "c3", "c4"]);
  });
  it("anderes Lebensmittel lässt Gewicht und Sperre", () => {
    const m = C.setFood(t1, sp, { name: "Spaghetti, gekocht", kcalPer100g: 158, source: "BLS", blsCode: "B1" });
    expect(m.components[0]).toMatchObject({ name: "Spaghetti, gekocht", kcalPer100g: 158, source: "BLS", blsCode: "B1", grams: 200, locked: true });
    expect(C.mealKcal(C.setFood(a, oil, food("Öl", 900)))).toBe(669);
    expect(C.setFood(a, "zz", food("x", 1))).toEqual(a);
  });
});

describe("Portion und Zurücksetzen", () => {
  it("klein, groß, mittel", () => {
    const small = C.applyPortion(a, "SMALL", factors);
    expect(grams(small)).toEqual([188, 113, 7, 7]);
    expect([small.totalGrams, C.mealKcal(small), small.portion]).toEqual([315, 495, "SMALL"]);
    expect(grams(C.applyPortion(t1, "LARGE", factors))).toEqual([200, 287, 19, 19]);
    expect(C.applyPortion(C.setTotalGrams(t1, 520), "MEDIUM", factors)).toMatchObject({ totalGrams: 420, portion: "MEDIUM" });
  });
  it("nie unter die gesperrten", () => {
    expect(grams(C.applyPortion(set(set(a, sp, 250), sauce, 150), "SMALL", factors))).toEqual([250, 150, 0, 0]);
  });
  it("Zurücksetzen", () => {
    const m = C.applyPortion(C.addComponent(C.toggleLock(C.setTotalGrams(t1, 520), oil), food("B", 700), 5), "LARGE", factors);
    expect(C.resetMeal(m)).toEqual(a);
  });
  it("KI-Schätzung ohne Zutaten", () => {
    const f = { ...C.emptyMeal("Pizza"), editable: false, fallbackKcal: 850 };
    expect((["SMALL", "MEDIUM", "LARGE"] as const).map((p) => C.mealKcal(C.applyPortion(f, p, factors)))).toEqual([638, 850, 1063]);
    expect(C.addComponent(f, food("x", 1), 1)).toEqual(f);
    expect(C.rebaseMeal(f)).toEqual(f);
  });
  it("neuer Ausgangsstand: ohne Sperren, gleiche Werte", () => {
    const m = C.rebaseMeal({ ...C.applyPortion(t1, "LARGE", factors), totalOpen: true });
    expect(m).toMatchObject({ totalGrams: 525, portion: "MEDIUM", portionFactor: 1, totalOpen: false, baseline: { totalGrams: 525 } });
    expect(m.components.some((c) => c.locked)).toBe(false);
    expect(C.resetMeal(m)).toEqual(m);
    expect(C.toStored(m)).not.toHaveProperty("totalOpen");
  });
});

describe("offenes Gesamtgewicht (D-102)", () => {
  const n = of(["Nudeln", 200, 150], ["Sauce", 100, 80], ["Käse", 50, 400]);
  const open = C.toggleTotalLock(n);
  it("geschlossen zum Vergleich", () => {
    expect(grams(set(n, "c0", 250))).toEqual([250, 67, 33]);
    const e = C.setComponentGrams(C.toggleLock(n, "c2"), "c0", 400);
    expect([e.clampedTo, grams(e.meal)]).toEqual([300, [300, 0, 50]]);
  });
  it("ändert nur die eine Zutat, ohne Grenze", () => {
    const m = set(open, "c0", 250);
    expect(grams(m)).toEqual([250, 100, 50]);
    expect([C.mealKcal(m), m.portion, m.totalOpen]).toEqual([655, "ADJUSTED", true]);
    expect(C.setComponentGrams(open, "c0", 1000)).toMatchObject({ meal: { totalGrams: 1150 }, clampedTo: null });
    expect(grams(set(m, "c1", 60))).toEqual([250, 60, 50]);
    expect(set(open, "c2", 0).totalGrams).toBe(300);
  });
  it("Gesamtgewicht direkt, Schließen, Zurücksetzen", () => {
    expect(grams(C.setTotalGrams(C.toggleLock(open, "c0"), 450))).toEqual([200, 167, 83]);
    expect(C.toggleTotalLock(open)).toEqual(n);
    expect(C.resetMeal(set(open, "c0", 250))).toEqual(n);
    expect(grams(set(C.toggleTotalLock(set(open, "c0", 250)), "c1", 100))).toEqual([250, 100, 50]);
  });
});

it("leere Mahlzeit lässt sich erst mit Zutaten speichern", () => {
  const e = C.emptyMeal("Neu");
  expect(C.isMealKcal(C.mealKcal(e))).toBe(false);
  const m = C.addComponent(e, food("Reis", 130), 120);
  expect([grams(m), C.mealKcal(m)]).toEqual([[120], 156]);
  expect(C.isMealKcal(5001)).toBe(false);
});
