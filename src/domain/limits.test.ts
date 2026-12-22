import { expect, it } from "vitest";
import { normalizeTaps, sanitizeAmounts } from "./intake";
import { coerceReminderTime, snapStepBaseline } from "./settings";

it("Klickzähler: Ungültiges entfällt, Anzahl wird auf 999 gekappt", () => {
  expect(normalizeTaps({ 500: 0, 330: -1, 0: 3, 200: 1000 })).toEqual({ 200: 999 });
  expect(normalizeTaps({ "-1": 3, x: 1, " 500 ": 2 })).toEqual({ 500: 2 });
  expect(normalizeTaps({})).toEqual({});
});

it("Getränkemengen: nur erlaubte, aufsteigend, sonst Standard", () => {
  expect(sanitizeAmounts([500, 250, 5, 100])).toEqual([100, 500]);
  expect(sanitizeAmounts([250])).toEqual([200, 330, 500]);
});

it("Schritte-Sockel: 0..10000 im 500er-Raster", () => {
  expect([-300, 20_000, 3100, 3250].map(snapStepBaseline)).toEqual([0, 10_000, 3000, 3500]);
});

it("Erinnerung: begrenzt auf 12:00..23:59, unlesbar ergibt 22:00", () => {
  expect(["03:00", "23:59:30", "18:45", "24:00", "abends"].map(coerceReminderTime)).toEqual(["12:00", "23:59", "18:45", "22:00", "22:00"]);
});
