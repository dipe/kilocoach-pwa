// Produkt zu einem Barcode bei Open Food Facts nachschlagen (D-60). Gesendet wird nur die Nummer: ohne Cookies, ohne Key, ohne Herkunftsseite.

import { type ProductResult, parseBarcode, parseProduct } from "../domain/product";

const FIELDS = "product_name,product_name_de,nutriments,serving_quantity,product_quantity";
const TIMEOUT_MS = 15_000;

/** Wirft nie; eine ungültige Nummer löst keine Anfrage aus. */
export async function lookupProduct(barcode: string, timeoutMs = TIMEOUT_MS): Promise<ProductResult> {
  const code = parseBarcode(barcode);
  if (!code) return { kind: "NOT_FOUND" };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}?fields=${FIELDS}`, {
      credentials: "omit", referrerPolicy: "no-referrer", signal: controller.signal,
    });
    if (response.status === 404) return { kind: "NOT_FOUND" };
    if (response.status !== 200) return { kind: "UNAVAILABLE" };
    const text = await response.text();
    try {
      return parseProduct(JSON.parse(text));
    } catch {
      return { kind: "UNAVAILABLE" };
    }
  } catch {
    return { kind: "NETWORK" };
  } finally {
    clearTimeout(timer);
  }
}
