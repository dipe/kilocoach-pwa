// Portiert aus IntakeTest, RepeatIntakeTest, DishTest, DishListViewModelTest, DrinksTest und DrinksViewModelTest.
import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import type { Dish, IntakeEntry, MealComposition } from "../domain/model";
import { DRINK_TYPE_SEEDS } from "../domain/seeds";
import { parseDate, plusDays } from "../domain/time";
import { KilocoachDb } from "./db";
import { changeDrink, deleteDrinkType, saveDrinkType, setDrink, setDrinkTypeFavorite } from "./drinks";
import { addDishToDay, addManualIntake, deleteDish, deleteIntake, editIntake, repeatIntake, restoreIntake, saveDish, setDishFavorite } from "./intake";

const day = parseDate("2026-06-08");
const [cola, , beer] = DRINK_TYPE_SEEDS.map((t) => t.id) as [string, string, string];
const T1 = "2026-06-10T17:00:00.000Z";
const T2 = "2026-06-11T01:30:00.000Z";
let n = 0;
let database: KilocoachDb;
beforeEach(async () => {
  database = new KilocoachDb(`intake-${n++}`);
  await database.drinkTypes.bulkPut(DRINK_TYPE_SEEDS);
});
const ctx = (at = T1) => ({ database, now: Date.parse(at) });
const entries = (date = day) => database.intake.where("logicalDate").equals(date).sortBy("timestamp");
const composition: MealComposition = {
  name: "Pasta", components: [{ id: "c0", name: "Nudeln", grams: 200, kcalPer100g: 150, locked: false, source: "USER", blsCode: null }],
  totalGrams: 200, portion: "MEDIUM", baseline: { components: [], totalGrams: 200 }, editable: true, fallbackKcal: null, portionFactor: 1,
};
const dish = (id: string, name: string, kcal: number, more: Partial<Dish> = {}): Dish =>
  ({ id, updatedAt: "2026-06-01T00:00:00.000Z", name, kcal, lastUsedAt: null, composition: null, origin: "MANUAL", favorite: false, ...more });

describe("Einträge", () => {
  it("gehört zum gewählten Tag, Zeitstempel ist jetzt", async () => {
    const e = await addManualIntake(day, "  Apfel ", 95, ctx());
    expect(e).toMatchObject({ logicalDate: day, timestamp: T1, updatedAt: T1, source: "MANUAL", name: "Apfel", kcal: 95 });
    expect(await entries()).toEqual([e]);
  });
  it("ungültige Eingabe schreibt nichts", async () => {
    await expect(addManualIntake(day, "", 100, ctx())).rejects.toThrow(RangeError);
    await expect(addManualIntake(day, "x", 5001, ctx())).rejects.toThrow(RangeError);
    expect(await entries()).toEqual([]);
  });
  it("Bearbeiten ändert nur Name, kcal und updatedAt; Löschen lässt sich zurücknehmen", async () => {
    const e = await addManualIntake(day, "Apfel", 95, ctx());
    await editIntake(e.id, " Birne ", 90, ctx(T2));
    const edited = { ...e, name: "Birne", kcal: 90, updatedAt: T2 };
    expect(await entries()).toEqual([edited]);
    await deleteIntake(e.id, ctx());
    expect(await entries()).toEqual([]);
    await expect(editIntake(e.id, "x", 1, ctx())).rejects.toThrow(RangeError);
    await restoreIntake(edited, ctx());
    expect(await entries()).toEqual([edited]);
  });
  it("„Noch einmal“: neue Id und Zeit, sonst wie das Original", async () => {
    const o: IntakeEntry = { ...(await addManualIntake(day, "Pasta", 375, ctx())), source: "DISH", dishId: "d1", composition };
    await restoreIntake(o, ctx());
    const copy = await repeatIntake(o, " Nudeln ", 300, ctx(T2));
    expect(copy).toEqual({ ...o, id: copy.id, name: "Nudeln", kcal: 300, updatedAt: T2, timestamp: T2 });
    expect(copy.id).not.toBe(o.id);
    expect(await entries()).toEqual([o, copy]);
    expect((await repeatIntake({ ...o, composition: { ...composition, editable: false } }, "P", 1, ctx())).composition).toBeNull();
    await expect(repeatIntake(o, "Pasta", 0, ctx())).rejects.toThrow(RangeError);
  });
});

describe("Gerichte", () => {
  it("Antippen kopiert das Gericht und setzt lastUsedAt", async () => {
    await database.dishes.put(dish("B", "Pasta", 300, { composition }));
    const e = await addDishToDay("B", day, ctx());
    expect(e).toMatchObject({ logicalDate: day, timestamp: T1, source: "DISH", dishId: "B", name: "Pasta", kcal: 300, composition });
    expect(await database.dishes.get("B")).toMatchObject({ lastUsedAt: T1, updatedAt: T1 });
    await expect(addDishToDay("x", day, ctx())).rejects.toThrow(RangeError);
  });
  it("Ändern und Löschen lassen Einträge unberührt", async () => {
    await database.dishes.put(dish("P", "Pizza", 700, { composition, lastUsedAt: T1 }));
    await addDishToDay("P", day, ctx());
    await saveDish("pizza", "800", { id: "P" }, ctx(T2));
    expect(await database.dishes.get("P")).toMatchObject({ name: "pizza", kcal: 800, lastUsedAt: T1, updatedAt: T2, composition });
    await addDishToDay("P", day, ctx(T2));
    await deleteDish("P", ctx());
    expect((await entries()).map((e) => e.kcal)).toEqual([700, 800]);
  });
  it("neues Gericht ist Favorit; doppelter Name schreibt nichts", async () => {
    expect((await saveDish(" Pizza ", "700", {}, ctx())).errors).toBeNull();
    const [saved] = await database.dishes.toArray();
    expect(saved).toMatchObject({ name: "Pizza", kcal: 700, favorite: true, origin: "MANUAL", lastUsedAt: null });
    expect((await saveDish("PIZZA", "1", {}, ctx())).errors).toEqual({ name: "DUPLICATE" });
    expect(await database.dishes.count()).toBe(1);
    await setDishFavorite(saved!, false, ctx(T2));
    expect(await database.dishes.get(saved!.id)).toMatchObject({ favorite: false, updatedAt: T2 });
  });
  it("„Zur Gerichteliste“ übernimmt Herkunft und Zutaten", async () => {
    const e = await addManualIntake(day, "Pasta", 300, ctx());
    await saveDish("Pasta", "300", { from: { ...e, source: "PHOTO_AI", composition } }, ctx());
    expect((await database.dishes.toArray())[0]).toMatchObject({ origin: "PHOTO", composition });
  });
});

describe("Zutaten", () => {
  const more: MealComposition = { ...composition, totalGrams: 300, components: [{ ...composition.components[0]!, grams: 300 }] };
  it("neue Mahlzeit, ändern, kopieren", async () => {
    const e = await addManualIntake(day, "Pasta", 300, { ...ctx(), composition });
    expect(e).toMatchObject({ source: "MANUAL", composition });
    await editIntake(e.id, "Pasta", 310, ctx());
    expect((await entries())[0]).toMatchObject({ kcal: 310, composition });
    await editIntake(e.id, "Pasta", 450, { ...ctx(), composition: more });
    expect((await entries())[0]).toMatchObject({ kcal: 450, composition: more });
    expect((await repeatIntake(e, "Pasta", 450, { ...ctx(T2), composition: more })).composition).toEqual(more);
    expect((await addManualIntake(day, "Leer", 100, { ...ctx(), composition: { ...composition, components: [] } })).composition).toBeNull();
  });
  it("Gericht: ergänzen, behalten, ersetzen", async () => {
    await database.dishes.put(dish("P", "Pasta", 700, { lastUsedAt: T1, origin: "PHOTO" }));
    await saveDish("Pasta", "300", { id: "P", composition }, ctx());
    expect(await database.dishes.get("P")).toMatchObject({ kcal: 300, composition });
    expect((await saveDish("PASTA", "450", { composition: more }, ctx())).errors).toEqual({ name: "DUPLICATE" });
    expect((await saveDish(" PASTA ", "450", { composition: more, replace: true }, ctx(T2))).errors).toBeNull();
    expect(await database.dishes.toArray()).toEqual([dish("P", "Pasta", 450, { composition: more, lastUsedAt: T1, origin: "PHOTO", updatedAt: T2 })]);
    expect((await saveDish("Pasta", "0", { replace: true }, ctx())).errors).toEqual({ kcal: "OUT_OF_RANGE" });
  });
});

describe("Getränke", () => {
  const only = async (typeId: string, date = day) => (await entries(date)).find((e) => e.drinkTypeId === typeId)!;

  it("anlegen, ändern (gleiche Id und Zeit), auf 0 löschen", async () => {
    await setDrink(day, cola, { liters: 0.5, taps: { 500: 1 } }, ctx());
    const first = await only(cola);
    expect(first).toMatchObject({ name: "Cola", kcal: 210, source: "DRINK", timestamp: T1, drinkTaps: { 500: 1 } });
    await setDrink(day, cola, { liters: 0.3, taps: {} }, ctx(T2));
    expect(await only(cola)).toEqual({ ...first, liters: 0.3, kcal: 126, updatedAt: T2, drinkTaps: null });
    await setDrink(day, cola, { liters: 0, taps: {} }, ctx());
    expect(await entries()).toEqual([]);
  });
  it("Tipps summieren sich, gerundet wird je Eintrag", async () => {
    for (let i = 0; i < 3; i++) await changeDrink(day, beer, 330, ctx());
    expect(await only(beer)).toMatchObject({ liters: 0.99, kcal: 426, drinkTaps: { 330: 3 } });
    await changeDrink(plusDays(day, 1), beer, 500, ctx());
    expect((await only(beer)).liters).toBe(0.99);
  });
  it("Zurücksetzen und „Rückgängig“ über den Stand davor", async () => {
    await changeDrink(day, cola, 500, ctx());
    await changeDrink(day, cola, 500, ctx());
    expect(await changeDrink(day, cola, 330, ctx())).toEqual({ liters: 1, taps: { 500: 2 } });
    expect(await only(cola)).toMatchObject({ liters: 1.33, kcal: 559, drinkTaps: { 330: 1, 500: 2 } });
    const before = await changeDrink(day, cola, null, ctx());
    expect(await entries()).toEqual([]);
    await setDrink(day, cola, before!, ctx());
    expect(await only(cola)).toMatchObject({ liters: 1.33, drinkTaps: { 330: 1, 500: 2 } });
  });
  it("bei 10 l zählt auch der Tipp nicht", async () => {
    await setDrink(day, cola, { liters: 9.9, taps: { 1000: 3 } }, ctx());
    expect(await changeDrink(day, cola, 500, ctx())).toEqual({ liters: 9.9, taps: { 1000: 3 } });
    expect(await changeDrink(day, cola, 500, ctx())).toBeNull();
    expect(await only(cola)).toMatchObject({ liters: 10, drinkTaps: { 1000: 3, 500: 1 } });
  });
  it("gleichzeitige Tipps gehen nicht verloren", async () => {
    await Promise.all(Array.from({ length: 5 }, () => changeDrink(day, cola, 330, ctx())));
    expect(await only(cola)).toMatchObject({ liters: 1.65, drinkTaps: { 330: 5 } });
  });
  it("mehrere Einträge desselben Getränks werden beim nächsten Tipp zusammengeführt", async () => {
    await setDrink(day, cola, { liters: 0.5, taps: { 500: 1 } }, ctx());
    const first = await only(cola);
    await restoreIntake({ ...first, id: "zweiter", timestamp: T2 }, ctx());
    await changeDrink(day, cola, 330, ctx());
    expect(await entries()).toEqual([expect.objectContaining({ id: first.id, liters: 1.33, drinkTaps: { 330: 1, 500: 2 } })]);
  });
  it("neuer kcal-Wert gilt nur für neu Gespeichertes; gelöschtes Getränk nur zurücksetzbar", async () => {
    await changeDrink(day, cola, 500, ctx());
    await saveDrinkType({ name: "Cola", kcalText: "400", amountsMl: new Set([500]), favorite: true }, cola, ctx());
    expect((await only(cola)).kcal).toBe(210);
    await setDrink(day, cola, { liters: 0.5, taps: { 500: 1 } }, ctx());
    expect((await only(cola)).kcal).toBe(200);
    await deleteDrinkType(cola, ctx());
    expect(await changeDrink(day, cola, 500, ctx())).toBeNull();
    expect(await only(cola)).toMatchObject({ name: "Cola", kcal: 200 });
    await changeDrink(day, cola, null, ctx());
    expect(await entries()).toEqual([]);
  });
  it("Verwaltung: anlegen, Fehler, Stern", async () => {
    const wrong = await saveDrinkType({ name: "bier", kcalText: "0", amountsMl: new Set(), favorite: true }, undefined, ctx());
    expect(wrong.errors).toEqual({ name: "DUPLICATE", kcal: "OUT_OF_RANGE", amounts: true });
    expect(await database.drinkTypes.count()).toBe(3);
    await saveDrinkType({ name: "Spezi", kcalText: "400", amountsMl: new Set([750]), favorite: true }, undefined, ctx());
    expect(await database.drinkTypes.filter((t) => t.name === "Spezi").first()).toMatchObject({ kcalPerLiter: 400, amountsMl: [750], favorite: true });
    await setDrinkTypeFavorite(DRINK_TYPE_SEEDS[0]!, true, ctx(T2));
    expect(await database.drinkTypes.get(cola)).toMatchObject({ favorite: true, updatedAt: T2 });
  });
});
