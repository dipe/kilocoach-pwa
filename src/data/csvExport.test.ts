// Portiert aus CsvExporterTest; das ZIP prüft zusätzlich das Systemprogramm unzip.
import "fake-indexeddb/auto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import type { DayStatus, DaySummary } from "../domain/balance";
import { type CsvInputs, csvFiles, zipFiles } from "../domain/csv";
import type { ActivityEntry, IntakeEntry, IntakeSource } from "../domain/model";
import { parseDate } from "../domain/time";
import { exportCsv } from "./csvExport";
import { KilocoachDb } from "./db";

const D = parseDate("2025-06-01");
const none: CsvInputs = { days: [], intake: [], activities: [], activityTypes: [], weights: [] };
const lines = (inputs: Partial<CsvInputs>, name: string) => {
  const { text } = csvFiles({ ...none, ...inputs }, "Europe/Berlin").find((f) => f.name === name)!;
  expect(text.startsWith("\uFEFF")).toBe(true);
  expect(text.endsWith("\r\n")).toBe(true);
  return text.slice(1, -2).split("\r\n");
};
const summary = (day: string, status: DayStatus, intakeKcal: number, tdee: number, activityKcal = 0): DaySummary => ({
  date: parseDate(day), trendKg: 80, bmr: 1700, baseFactor: 1.35, targetDeficit: 500, activityKcal, tdee, intakeKcal, minIntake: 1500, balance: intakeKcal - tdee, status,
});
const meal = (id: string, name: string, time: string, source: IntakeSource = "MANUAL"): IntakeEntry => ({
  id, updatedAt: "", logicalDate: D, timestamp: `2025-06-01T${time}:00.000Z`, name, kcal: 700, source, dishId: null, drinkTypeId: null, liters: null,
});

it("Gewicht mit Dezimalkomma und Uhrzeit des Geräts", () => {
  expect(lines({ weights: [{ id: "w1", updatedAt: "", logicalDate: D, timestamp: "2025-06-01T05:30:00.000Z", kg: 80.5 }] }, "gewichte.csv"))
    .toEqual(["Datum;Uhrzeit;Gewicht_kg", "01.06.2025;07:30;80,5"]);
});

it("Mahlzeiten: Reihenfolge, Semikolon, Anführungszeichen, keine Formeln", () => {
  const intake = [meal("i3", "Cola", "12:00", "DRINK"), meal("i1", "Pizza; groß", "10:15"), meal("i2", 'Das "Beste"', "11:00"), meal("i4", "=1+1", "12:30", "BARCODE"), meal("i5", "Mitternacht", "22:05", "PHOTO_AI")];
  expect(lines({ intake }, "mahlzeiten.csv")).toEqual([
    "Datum;Uhrzeit;Name;kcal;Quelle",
    '01.06.2025;12:15;"Pizza; groß";700;Manuell',
    '01.06.2025;13:00;"Das ""Beste""";700;Manuell',
    "01.06.2025;14:00;Cola;700;Getränk",
    "01.06.2025;14:30;'=1+1;700;Barcode",
    "01.06.2025;00:05;Mitternacht;700;Foto-KI",
  ]);
});

it("Tage mit Status, Aktivität und normalem Minuszeichen", () => {
  const days = [summary("2025-06-01", "CLOSED", 1900, 2328, 428.4), summary("2025-06-02", "OPEN", 100, 2000), summary("2025-06-03", "INVALID", 900, 2000)];
  expect(lines({ days }, "tage.csv")).toEqual([
    "Datum;Status;Zufuhr_kcal;Aktivität_kcal;TDEE_kcal;Bilanz_kcal;Trendgewicht_kg",
    "01.06.2025;ABGESCHLOSSEN;1900;428;2328;-428;80,0",
    "02.06.2025;OFFEN;100;0;2000;-1900;80,0",
    "03.06.2025;UNGÜLTIG;900;0;2000;-1100;80,0",
  ]);
});

it("Aktivitäten: Netto-kcal, unbekannter Typ, ausgeschlossene fehlen", () => {
  const activity = (id: string, typeId: string, excluded = false): ActivityEntry =>
    ({ id, updatedAt: "", logicalDate: D, typeId, durationMin: 30, source: "MANUAL", externalId: null, excluded, steps: null }) as ActivityEntry;
  // (6 − 1) MET · 1700 kcal / 1440 min · 30 min = 177,08
  expect(lines({
    days: [summary("2025-06-01", "OPEN", 0, 2000)], activityTypes: [{ id: "t2", updatedAt: "", name: "Sport", met: 6 }],
    activities: [activity("a1", "t2"), activity("a2", "unbekannt"), activity("a3", "t2", true)],
  }, "aktivitaeten.csv")).toEqual(["Datum;Aktivität;Dauer_min;kcal", "01.06.2025;Sport;30;177", "01.06.2025;Unbekannt;30;0"]);
});

it("leere Datenbank: vier Dateien nur mit Kopfzeile; unzip hält das ZIP für gültig", async () => {
  const dir = mkdtempSync(join(tmpdir(), "kilocoach-csv-"));
  try {
    const unzip = (zip: Uint8Array, ...args: string[]) => {
      writeFileSync(join(dir, "x.zip"), zip);
      return execFileSync("unzip", [...args.slice(0, 1), join(dir, "x.zip"), ...args.slice(1)]);
    };
    const empty = await exportCsv({ database: new KilocoachDb("csv-leer"), now: Date.UTC(2025, 5, 3, 10), zone: "Europe/Berlin" });
    expect(unzip(empty, "-Z1").toString().trim().split("\n")).toEqual(["tage.csv", "mahlzeiten.csv", "aktivitaeten.csv", "gewichte.csv"]);
    expect([...unzip(empty, "-p", "gewichte.csv")].slice(0, 3)).toEqual([0xef, 0xbb, 0xbf]);
    expect(unzip(empty, "-p", "gewichte.csv").toString()).toBe("\uFEFFDatum;Uhrzeit;Gewicht_kg\r\n");
    const full = zipFiles(csvFiles({ ...none, intake: [meal("1", "Käse", "10:00")] }, "Europe/Berlin"), new Date(2026, 11, 23, 9, 41));
    expect(unzip(full, "-t").toString()).toContain("No errors detected");
    expect(unzip(full, "-p", "mahlzeiten.csv").toString()).toContain("Käse");
  } finally {
    rmSync(dir, { recursive: true });
  }
});
