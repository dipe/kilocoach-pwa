// Portiert aus OpenFoodFactsLookupTest und BarcodeViewModelTest (Produktkarte, Speichern, Gerichteliste).
import "fake-indexeddb/auto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type ProductResult, cardOf, cardValues, parseBarcode } from "../domain/product";
import { parseDate } from "../domain/time";
import { KilocoachDb } from "./db";
import { addManualIntake, saveDish } from "./intake";
import { lookupProduct } from "./products";

const answer = (status: number, body: string) => {
  const mock = vi.fn<typeof fetch>(async () => new Response(body, { status }));
  vi.stubGlobal("fetch", mock);
  return mock;
};
const product = (fields: object) => JSON.stringify({ code: "4001234567890", status: 1, product: fields });
afterEach(() => vi.unstubAllGlobals());

describe("Nachschlagen", () => {
  it("Name, kcal, Portion; gesendet wird nur die Nummer", async () => {
    const mock = answer(200, product({
      product_name_de: "Haselnusscreme", product_name: "Hazelnut spread", nutriments: { "energy-kcal_100g": 539 }, serving_quantity: 15,
    }));
    expect(await lookupProduct("4001234567890")).toEqual({
      kind: "FOUND", product: { name: "Haselnusscreme", kcalPer100g: 539, servingGrams: 15, packageGrams: null },
    });
    const [url, init] = mock.mock.calls[0]!;
    expect(url).toBe("https://world.openfoodfacts.org/api/v2/product/4001234567890?fields=product_name,product_name_de,nutriments,serving_quantity,product_quantity");
    expect(init).toMatchObject({ credentials: "omit", referrerPolicy: "no-referrer" });
    expect(init).not.toHaveProperty("headers");
  });

  it("kJ, wenn kcal fehlen", async () => {
    answer(200, product({ product_name: "Keks", nutriments: { energy_100g: 2252 } }));
    const r = await lookupProduct("12345678");
    expect(r.kind === "FOUND" && r.product.kcalPer100g).toBeCloseTo(538.2, 1);
    expect(r.kind === "FOUND" && cardOf(r).kcalText).toBe("538,2");
  });

  it("Zahlen als Text, unbrauchbare Mengen", async () => {
    answer(200, product({ product_name: "Joghurt", nutriments: { "energy-kcal_100g": "61,5" }, product_quantity: "400" }));
    expect(await lookupProduct("12345678")).toMatchObject({ product: { kcalPer100g: 61.5, servingGrams: null, packageGrams: 400 } });
    answer(200, product({ product_name: "X", nutriments: { "energy-kcal_100g": 10 }, serving_quantity: 0, product_quantity: "abc" }));
    expect(await lookupProduct("12345678")).toMatchObject({ product: { servingGrams: null, packageGrams: null } });
  });

  it.each<[string, number, string, ProductResult]>([
    ["Status 0", 200, '{"code":"12345678","status":0}', { kind: "NOT_FOUND" }],
    ["404", 404, '{"status":0}', { kind: "NOT_FOUND" }],
    ["ohne Energie", 200, product({ product_name: "Mysteriös", nutriments: {} }), { kind: "NO_KCAL", name: "Mysteriös" }],
    ["503", 503, "", { kind: "UNAVAILABLE" }],
    ["kein JSON", 200, "<html>", { kind: "UNAVAILABLE" }],
    ["JSON ohne Objekt", 200, "null", { kind: "UNAVAILABLE" }],
  ])("%s", async (_, status, body, expected) => {
    answer(status, body);
    expect(await lookupProduct("12345678")).toEqual(expected);
  });

  it("keine Verbindung und Zeitüberschreitung", async () => {
    vi.stubGlobal("fetch", async () => { throw new TypeError("Failed to fetch"); });
    expect(await lookupProduct("12345678")).toEqual({ kind: "NETWORK" });
    vi.stubGlobal("fetch", (_: string, init: RequestInit) => new Promise((_, reject) => init.signal!.addEventListener("abort", () => reject(init.signal!.reason))));
    expect(await lookupProduct("12345678", 10)).toEqual({ kind: "NETWORK" });
  });

  it("ungültige Nummer löst keine Anfrage aus", async () => {
    const mock = answer(200, "{}");
    for (const code of ["12AB", "", "1234567", "123456789012345"]) expect(await lookupProduct(code)).toEqual({ kind: "NOT_FOUND" });
    expect(mock).not.toHaveBeenCalled();
    expect(parseBarcode(" 4 001234 567890 ")).toBe("4001234567890");
  });
});

describe("Produktkarte", () => {
  const spread = (servingGrams: number | null = 15, packageGrams: number | null = null) =>
    cardOf({ kind: "FOUND", product: { name: "Haselnusscreme", kcalPer100g: 539, servingGrams, packageGrams } });

  it("Menge: Portion, sonst Packung, sonst 100 g", () => {
    expect(spread()).toEqual({ name: "Haselnusscreme", kcalText: "539", gramsText: "15" });
    expect(cardValues(spread()).kcal).toBe(81); // 80,85
    expect(cardValues({ ...spread(), gramsText: "30" }).kcal).toBe(162); // 161,7
    expect(spread(null, 400).gramsText).toBe("400");
    expect(spread(null).gramsText).toBe("100");
  });

  it("Komma, Punkt und Grenzen", () => {
    const at = (kcalText: string, gramsText: string) => cardValues({ name: "X", kcalText, gramsText });
    expect(at("61,5", "200").kcal).toBe(123);
    expect(at("61.5", "200").kcal).toBe(123);
    expect(at("901", "200").kcal).toBeNull();
    expect(at("-1", "200").kcal).toBeNull();
    expect(at("539", "2001").kcal).toBeNull();
    expect(at("539", "1,5").kcal).toBeNull();
    expect(at("539", "0").canSave).toBe(false);
    expect(at("900", "1000")).toMatchObject({ kcal: 9000, canSave: false });
    expect(at("0", "100")).toMatchObject({ kcal: 0, canSave: false });
    expect(cardValues({ ...spread(), name: "  " }).canSave).toBe(false);
  });

  it("ohne kcal ist die Angabe Pflicht; lange Namen werden gekürzt", () => {
    const card = cardOf({ kind: "NO_KCAL", name: "Mysteriös" });
    expect(card).toEqual({ name: "Mysteriös", kcalText: "", gramsText: "100" });
    expect(cardValues(card).canSave).toBe(false);
    expect(cardValues({ ...card, kcalText: "200" })).toMatchObject({ kcal: 200, canSave: true });
    expect(cardValues({ ...cardOf({ kind: "NO_KCAL", name: "x".repeat(90) }), kcalText: "200" }).canSave).toBe(true);
  });
});

it("Eintrag und Gericht behalten die Herkunft Barcode", async () => {
  const database = new KilocoachDb("products");
  const entry = await addManualIntake(parseDate("2026-06-08"), "Haselnusscreme", 162, { database, source: "BARCODE" });
  expect(entry).toMatchObject({ source: "BARCODE", kcal: 162, logicalDate: "2026-06-08" });
  expect((await saveDish("Haselnusscreme", "162", { origin: "BARCODE" }, { database })).errors).toBeNull();
  expect(await database.dishes.toArray()).toMatchObject([{ name: "Haselnusscreme", kcal: 162, origin: "BARCODE" }]);
  expect((await saveDish("Haselnusscreme", "162", { origin: "BARCODE" }, { database })).errors).toEqual({ name: "DUPLICATE" });
});
