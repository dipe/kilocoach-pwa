// @vitest-environment jsdom
// Ablauf in der Oberfläche: Onboarding ausfüllen, Startseite, Mehr → Profil, bearbeiten.
import "fake-indexeddb/auto";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { App } from "./App";
import { exportJson } from "./data/backup";
import { db } from "./data/db";

vi.mock("virtual:pwa-register/react", () => ({
  useRegisterSW: () => ({ needRefresh: [false, () => {}], offlineReady: [false, () => {}], updateServiceWorker: async () => {} }),
}));

beforeEach(async () => {
  // jsdom kennt weder modale Dialoge noch Bildlauf.
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  window.scrollTo = () => {};
  location.hash = "";
  await Promise.all(db.tables.map((t) => t.clear()));
});
afterEach(cleanup);

const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });
const birthYear = new Date().getFullYear() - 40;

async function onboard() {
  render(<App />);
  await screen.findByText("Willkommen bei Kilocoach");
  type("Größe (cm)", "180");
  type("Geburtsjahr", String(birthYear));
  fireEvent.click(screen.getByLabelText("männlich"));
  type("Gewicht (kg)", "80,5");
  fireEvent.click(button("Weiter"));
  await screen.findByRole("heading", { name: "Woche 1" });
}

it("Onboarding zeigt Fehler nur an berührten Feldern und sperrt „Weiter“", async () => {
  render(<App />);
  await screen.findByText("Willkommen bei Kilocoach");
  expect(button("Weiter").disabled).toBe(true);
  type("Größe (cm)", "250");
  expect(screen.getByText("Größe zwischen 120 und 230 cm")).toBeTruthy();
  expect(screen.queryByText("Pflichtfeld")).toBeNull();
});

it("Onboarding, Profil ansehen und bearbeiten", async () => {
  await onboard();
  fireEvent.click(screen.getByRole("link", { name: "Mehr" }));
  fireEvent.click(await screen.findByRole("link", { name: "Profil" }));
  expect(await screen.findByText("80,5 kg (BMI 24,8)")).toBeTruthy();
  expect(screen.getByText("1.735 kcal")).toBeTruthy();
  expect(screen.getByText(`${birthYear} (Alter 40)`)).toBeTruthy();

  fireEvent.click(button("Bearbeiten"));
  expect(screen.queryByLabelText("Gewicht (kg)")).toBeNull();
  type("Größe (cm)", "170");
  fireEvent.click(button("Speichern"));
  expect(await screen.findByText("170 cm")).toBeTruthy();
  await waitFor(() => expect(screen.queryByText("Profil bearbeiten")).toBeNull());
});

it("Gewicht erfassen, bearbeiten, löschen und wiederherstellen", async () => {
  await onboard();
  fireEvent.click(screen.getByRole("link", { name: "Gewicht" }));
  await screen.findByText("Trend 80,5 kg");
  // Die Startmessung ist nicht löschbar.
  expect(screen.queryByRole("button", { name: /löschen/ })).toBeNull();

  const start = (await db.weights.toArray())[0]!;
  const settings = (await db.kv.get("app"))!.value as { startDate: string };
  // Starttag in die Vergangenheit legen, damit heute eine zweite Messung möglich ist.
  await db.weights.put({ ...start, logicalDate: "2026-01-01" as never, timestamp: "2026-01-01T11:00:00.000Z" });
  await db.kv.put({ key: "app", value: { ...settings, startDate: "2026-01-01" } });
  await screen.findByText("01.01.2026");

  fireEvent.click(button("Gewicht erfassen"));
  type("Gewicht (kg)", "29,9");
  fireEvent.click(button("Speichern"));
  expect(await screen.findByText("Das Gewicht muss zwischen 30 und 300 kg liegen.")).toBeTruthy();
  type("Gewicht (kg)", "79,64");
  fireEvent.click(button("Speichern"));
  expect(await screen.findByText("79,6 kg")).toBeTruthy();

  fireEvent.click(screen.getAllByRole("button", { name: /bearbeiten/ })[0]!);
  expect(screen.queryByLabelText("Datum")).toBeNull();
  type("Gewicht (kg)", "78,2");
  fireEvent.click(button("Speichern"));
  expect(await screen.findByText("78,2 kg")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: /löschen/ }));
  fireEvent.click(button("Löschen"));
  await screen.findByText("Messung gelöscht");
  await waitFor(() => expect(screen.queryByText("78,2 kg")).toBeNull());
  fireEvent.click(button("Rückgängig"));
  expect(await screen.findByText("78,2 kg")).toBeTruthy();
});

it("Gewicht: Diagramm mit Zeiträumen und Prognose", async () => {
  await onboard();
  fireEvent.click(screen.getByRole("link", { name: "Gewicht" }));
  const chart = await screen.findByRole("img", { name: "Gewichtsdiagramm, Zeitraum 1 Woche, Trend 80,5 kg, 1 Messung im Zeitraum" });
  fireEvent.keyDown(chart, { key: "ArrowLeft" });
  expect(screen.getByText(/: Messung 80,5 kg, Trend 80,5 kg$/)).toBeTruthy();
  expect(screen.getByRole("link", { name: "Zielgewicht festlegen" }).getAttribute("href")).toBe("#/mehr/zielmarke");

  // Messung nach außerhalb der Woche verschieben: erst „Alles“ zeigt sie wieder.
  const start = (await db.weights.toArray())[0]!;
  await db.weights.put({ ...start, logicalDate: "2026-01-01" as never, timestamp: "2026-01-01T11:00:00.000Z" });
  expect(await screen.findByText("Keine Messung in diesem Zeitraum")).toBeTruthy();
  fireEvent.click(button("Alles"));
  expect(screen.getByRole("img", { name: /Zeitraum Alles/ })).toBeTruthy();

  const settings = (await db.kv.get("app"))!.value as object;
  await db.kv.put({ key: "app", value: { ...settings, targetWeightKg: 75 } });
  expect(await screen.findByText(/^Plan: Zielgewicht voraussichtlich am/)).toBeTruthy();
  expect(screen.getByText("Aktueller Verlauf: zu wenig Daten, mindestens 7 abgeschlossene Tage")).toBeTruthy();
  await db.kv.put({ key: "app", value: { ...settings, targetWeightKg: 81 } });
  expect(await screen.findByText("Zielgewicht laut Trend erreicht")).toBeTruthy();
});

it("Barcode: Nummer eingeben, Produkt übernehmen, speichern", async () => {
  const answers = [
    new Response('{"status":0}', { status: 404 }),
    new Response(JSON.stringify({ status: 1, product: { product_name_de: "Haselnusscreme", nutriments: { "energy-kcal_100g": 539 }, serving_quantity: 15 } })),
  ];
  const request = vi.fn(async () => answers.shift()!);
  vi.stubGlobal("fetch", request);
  await onboard();
  fireEvent.click(screen.getByRole("link", { name: "Mahlzeiten" }));
  fireEvent.click(await screen.findByRole("link", { name: "Barcode scannen" }));
  // jsdom hat keinen BarcodeDetector: nur die Eingabe der Nummer.
  expect(await screen.findByText(/^Dieser Browser kann Barcodes nicht/)).toBeTruthy();
  expect(screen.getByText("Die Barcode-Nummer wird an Open Food Facts gesendet.")).toBeTruthy();
  type("Barcode-Nummer", "123");
  fireEvent.click(button("Produkt suchen"));
  expect(screen.getByText("8 bis 14 Ziffern")).toBeTruthy();
  expect(request).not.toHaveBeenCalled();
  type("Barcode-Nummer", "4001234567890");
  fireEvent.click(button("Produkt suchen"));
  expect(await screen.findByText("Produkt nicht gefunden")).toBeTruthy();
  expect(button("Manuell eintragen")).toBeTruthy();
  fireEvent.click(button("Produkt suchen"));
  expect(await screen.findByText("81 kcal")).toBeTruthy();
  type("Menge in g", "0");
  expect(button("Speichern").disabled).toBe(true);
  type("Menge in g", "30");
  fireEvent.click(button("Zur Gerichteliste"));
  expect(await screen.findByText("Zur Gerichteliste hinzugefügt")).toBeTruthy();
  fireEvent.click(button("Speichern"));
  expect(await screen.findByText("Tagessumme: 162 kcal")).toBeTruthy();
  expect(screen.getByRole("img", { name: "Per Barcode erfasst" })).toBeTruthy();
  expect(await db.intake.toArray()).toMatchObject([{ name: "Haselnusscreme", kcal: 162, source: "BARCODE" }]);
  vi.unstubAllGlobals();
});

it("Mahlzeit mit Zutaten: anlegen, wieder öffnen, als Gericht speichern", async () => {
  vi.stubGlobal("fetch", async () => new Response("code\tname\tkcal\nA1\tNudeln, roh\t350\nA2\tNudeln, gekocht\t150\nA3\tTomatensoße\t80\n"));
  await onboard();
  fireEvent.click(screen.getByRole("link", { name: "Mahlzeiten" }));
  await screen.findByText("Noch nichts erfasst");
  type("Name", "Pasta");
  fireEvent.click(screen.getByRole("link", { name: "Mit Zutaten" }));
  expect((await screen.findByLabelText<HTMLInputElement>("Name der Mahlzeit")).value).toBe("Pasta");
  const add = async (query: string, food: RegExp, grams: string) => {
    fireEvent.click(button("Zutat hinzufügen"));
    type("Suche im BLS", query);
    fireEvent.click(await screen.findByRole("button", { name: food }));
    type("Wie viel Gramm? (1 bis 2000)", grams);
    fireEvent.click(button("Hinzufügen"));
  };
  await add("nudel", /^Nudeln, gekocht/, "200");
  await add("tomat", /^Tomatensoße/, "100");
  expect(screen.getByLabelText<HTMLInputElement>("Kalorien (kcal)").value).toBe("380");
  fireEvent.click(button("Speichern"));
  expect(await screen.findByText("Tagessumme: 380 kcal")).toBeTruthy();
  expect((await db.intake.toArray())[0]).toMatchObject({ name: "Pasta", source: "MANUAL", composition: { totalGrams: 300, baseline: { totalGrams: 300 } } });

  // Öffnen: festes Gesamtgewicht verteilt den Rest; „Zur Gerichteliste“ zweimal fragt nach.
  fireEvent.click(screen.getByRole("button", { name: /^(?!.*noch einmal).*Pasta/ }));
  const nudeln = await screen.findByLabelText<HTMLInputElement>("Nudeln, gekocht: Gramm");
  fireEvent.change(nudeln, { target: { value: "250" } });
  fireEvent.blur(nudeln);
  expect(screen.getByLabelText<HTMLInputElement>("Tomatensoße: Gramm").value).toBe("50");
  fireEvent.click(button("Zur Gerichteliste"));
  expect(await screen.findByText("Zur Gerichteliste hinzugefügt")).toBeTruthy();
  fireEvent.click(button("Zur Gerichteliste"));
  fireEvent.click(await screen.findByRole("button", { name: "Ersetzen" }));
  expect(await screen.findByText("Gericht ersetzt")).toBeTruthy();
  expect(await db.dishes.toArray()).toMatchObject([{ name: "Pasta", kcal: 415, composition: { totalGrams: 300 } }]);
  fireEvent.click(button("Speichern"));
  expect(await screen.findByText("Tagessumme: 415 kcal")).toBeTruthy();
  vi.unstubAllGlobals();
});

it("Import: ungültige Datei wird abgelehnt, gültige erst nach der Vorschau übernommen", async () => {
  await onboard();
  const json = await exportJson();
  location.hash = "#/mehr/einstellungen";
  await screen.findByText("Noch keine Sicherung exportiert.");
  const choose = (text: string) =>
    fireEvent.change(screen.getByLabelText("Sicherungsdatei"), { target: { files: [new File([text], "sicherung.json")] } });

  choose("kein json");
  expect(await screen.findByText("Das ist keine Kilocoach-Sicherung (kein gültiges JSON).")).toBeTruthy();
  fireEvent.click(button("OK"));

  await db.weights.clear();
  choose(json);
  expect(await screen.findByText("Gewichte: 1")).toBeTruthy();
  expect(await db.weights.count()).toBe(0);
  fireEvent.click(screen.getByLabelText("Ersetzen"));
  expect(screen.getByText(/Alle vorhandenen Daten in der App werden gelöscht/)).toBeTruthy();
  fireEvent.click(button("Importieren"));
  expect(await screen.findByText("Gewichte: 1 hinzugefügt, 0 aktualisiert, 0 unverändert")).toBeTruthy();
  expect(await db.weights.count()).toBe(1);
  expect(await screen.findByRole("button", { name: /herunterladen/ })).toBeTruthy();
});

it("Mahlzeit eintragen, bearbeiten, wiederholen, löschen und als Gericht übernehmen", async () => {
  await onboard();
  fireEvent.click(screen.getByRole("link", { name: "Mahlzeiten" }));
  await screen.findByText("Noch nichts erfasst");
  // Am Starttag geht es weder zurück noch in die Zukunft.
  expect(button("Voriger Tag").disabled).toBe(true);
  expect(button("Nächster Tag").disabled).toBe(true);

  fireEvent.click(button("Hinzufügen"));
  expect(screen.getByText("Bitte einen Namen eingeben")).toBeTruthy();
  type("Name", "Pasta");
  expect(screen.queryByText("Bitte einen Namen eingeben")).toBeNull();
  type("kcal", "5001");
  fireEvent.click(button("Hinzufügen"));
  expect(screen.getByText("Zwischen 1 und 5000 kcal")).toBeTruthy();
  type("kcal", "600");
  fireEvent.click(button("Hinzufügen"));
  expect(await screen.findByText("Tagessumme: 600 kcal")).toBeTruthy();
  expect(screen.getByLabelText<HTMLInputElement>("Name").value).toBe("");

  fireEvent.click(button("Pasta noch einmal hinzufügen"));
  const dialog = () => within(screen.getByRole("dialog"));
  fireEvent.change(dialog().getByLabelText("kcal"), { target: { value: "150" } });
  fireEvent.click(dialog().getByRole("button", { name: "Hinzufügen" }));
  expect(await screen.findByText("Tagessumme: 750 kcal")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: /Pasta\s*600 kcal/ }));
  fireEvent.click(button("Zur Gerichteliste"));
  expect(await screen.findByText("Zur Gerichteliste hinzugefügt")).toBeTruthy();
  fireEvent.click(button("Löschen"));
  expect(await screen.findByText("Eintrag gelöscht")).toBeTruthy();
  expect(await screen.findByText("Tagessumme: 150 kcal")).toBeTruthy();
  fireEvent.click(button("Rückgängig"));
  expect(await screen.findByText("Tagessumme: 750 kcal")).toBeTruthy();

  fireEvent.click(button("Liste"));
  fireEvent.click(screen.getByRole("button", { name: /^Manuell erfasst\s*Pasta/ }));
  expect(await screen.findByText("Hinzugefügt")).toBeTruthy();
  expect(await db.intake.count()).toBe(3);
  fireEvent.click(button("Rückgängig"));
  await waitFor(async () => expect(await db.intake.count()).toBe(2));
});

it("Getränke: hinzufügen, tippen, rückgängig, verwalten ohne den Reiter zu verlieren", async () => {
  await onboard();
  location.hash = "#/mahlzeiten";
  fireEvent.click(await screen.findByRole("button", { name: "Getränke" }));
  expect(screen.getByText(/Noch keine Favoriten/)).toBeTruthy();
  fireEvent.click(button("Getränk hinzufügen"));
  type("Getränk suchen", "CO");
  expect(screen.queryByRole("button", { name: /Bier/ })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /Cola/ }));

  // Schnelle Tipps zählen alle.
  fireEvent.click(button("0,5 Liter"));
  fireEvent.click(button("0,5 Liter"));
  expect(await screen.findByText("+ 0,5 l ×2")).toBeTruthy();
  expect(screen.getByText("Getränke: 420 kcal")).toBeTruthy();
  fireEvent.click(button("Zurücksetzen"));
  expect(await screen.findByText("0 l · 0 kcal")).toBeTruthy();
  fireEvent.click(button("Rückgängig"));
  expect(await screen.findByText("1 l · 420 kcal")).toBeTruthy();

  fireEvent.click(screen.getByRole("link", { name: "Getränke verwalten" }));
  fireEvent.click(await screen.findByRole("button", { name: "Bier: Favorit" }));
  await waitFor(() => expect(button("Bier: Favorit").getAttribute("aria-pressed")).toBe("true"));
  fireEvent.click(button("Neues Getränk"));
  type("Name", "cola");
  fireEvent.click(button("Speichern"));
  expect(await screen.findByText("Dieses Getränk existiert bereits")).toBeTruthy();
  expect(screen.getByText("Ganze Zahl von 1 bis 9000")).toBeTruthy();
  fireEvent.click(button("Abbrechen"));

  fireEvent.click(screen.getByRole("link", { name: "‹ Mahlzeiten" }));
  expect(await screen.findByRole("region", { name: "Bier" })).toBeTruthy();
  fireEvent.click(button("Cola löschen"));
  await waitFor(() => expect(screen.queryByRole("region", { name: "Cola" })).toBeNull());
  expect(await db.intake.count()).toBe(0);
});

it("Aktivität und Schritte eintragen, Typ bearbeiten, Löschschutz", async () => {
  await onboard();
  fireEvent.click(screen.getByRole("link", { name: "Aktivitäten" }));
  await screen.findByText("Noch keine Aktivität erfasst");
  fireEvent.click(button("Aktivität hinzufügen"));
  fireEvent.click(button("Gehen"));
  expect((await screen.findByLabelText<HTMLInputElement>("Dauer (Minuten)")).value).toBe("30");
  type("Dauer (Minuten)", "0");
  fireEvent.click(button("Hinzufügen"));
  expect(await screen.findByText("Zwischen 1 und 600")).toBeTruthy();
  type("Dauer (Minuten)", "60");
  // (3,8 − 1) × 1735 / 24 = 202,4
  expect(screen.getByText("≈ 202 kcal")).toBeTruthy();
  fireEvent.click(button("Hinzufügen"));
  expect(await screen.findByText("Summe: 202 kcal")).toBeTruthy();

  fireEvent.click(button("Schritte eintragen"));
  type("Schritte", "3.000");
  fireEvent.click(button("Hinzufügen"));
  expect(screen.getByText("Bis 3.000 Schritte gibt es nichts einzutragen")).toBeTruthy();
  type("Schritte", "8.234");
  fireEvent.click(button("Hinzufügen"));
  expect(await screen.findByText("8.234 Schritte · 52 min · Manuell")).toBeTruthy();
  expect(screen.getByText("möglicherweise doppelt")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /^Gehen60 min|^Gehen\s*60 min/ }));
  fireEvent.click(button("Löschen"));
  expect(await screen.findByText("Eintrag gelöscht")).toBeTruthy();
  await waitFor(() => expect(screen.queryByText("möglicherweise doppelt")).toBeNull());

  location.hash = "#/aktivitaeten/typen";
  await screen.findByRole("heading", { name: "Aktivitätstypen" });
  fireEvent.click(await screen.findByRole("button", { name: /^Gehen/ }));
  fireEvent.click(button("Löschen"));
  expect(await screen.findByText(/wird noch von Einträgen verwendet/)).toBeTruthy();
  type("MET", "24");
  fireEvent.click(button("Speichern"));
  expect(await screen.findByText("Zwischen 1 und 23")).toBeTruthy();
});

it("Startseite und Tagescheck: eintragen, ergänzen, Getränk zurücksetzen und zurückholen", async () => {
  await onboard();
  expect(screen.getByText("Heute noch nichts erfasst")).toBeTruthy();
  expect(screen.getByText("zu wenig Daten")).toBeTruthy();
  fireEvent.click(screen.getByRole("link", { name: "Getränk" }));
  expect((await screen.findByRole("button", { name: "Getränke" })).getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(button("Getränk hinzufügen"));
  fireEvent.click(screen.getByRole("button", { name: /Cola/ }));
  fireEvent.click(await screen.findByRole("button", { name: "0,33 Liter" }));
  await waitFor(async () => expect(await db.intake.count()).toBe(1));
  fireEvent.click(button("Manuell"));
  type("Name", "Pasta");
  type("kcal", "3000");
  fireEvent.click(button("Hinzufügen"));
  await waitFor(async () => expect(await db.intake.count()).toBe(2));

  fireEvent.click(screen.getByRole("link", { name: "Tagescheck" }));
  await screen.findByRole("heading", { name: "Tagescheck" });
  expect(await screen.findByText("Mahlzeiten: 3.000 kcal")).toBeTruthy();
  expect(screen.getByText("Aktivitäten: 0 kcal")).toBeTruthy();
  expect(screen.getByText("Heute – zählt ab 03:00")).toBeTruthy();
  expect(screen.getByRole("img", { name: /^Bilanz \+/ })).toBeTruthy();
  fireEvent.click(button("Zurücksetzen"));
  expect(await screen.findByText("Getränke: 0 kcal")).toBeTruthy();
  fireEvent.click(button("Rückgängig"));
  await waitFor(() => expect(screen.queryByText("Getränke: 0 kcal")).toBeNull());
});

it("Tag aus der Adresse: Grenzen, unlesbar gilt heute, Startseite führt zum ältesten offenen Tag", async () => {
  await onboard();
  const settings = (await db.kv.get("app"))!.value as { startDate: string };
  const before = (n: number) => new Date(Date.parse(settings.startDate) - n * 864e5).toISOString().slice(0, 10);
  await db.kv.put({ key: "app", value: { ...settings, startDate: before(3) } });
  fireEvent.click(await screen.findByRole("link", { name: /3 Vortage\s*ohne Einträge/ }));
  expect(await screen.findByText("Ohne Einträge – zählt nicht")).toBeTruthy();
  expect(location.hash).toBe(`#/tagescheck?tag=${before(3)}`);
  expect(button("Voriger Tag").disabled).toBe(true);

  fireEvent.click(screen.getByRole("link", { name: "Mahlzeit ergänzen" }));
  expect(await screen.findByRole("button", { name: "Hinzufügen" })).toBeTruthy();
  type("Name", "Brot");
  type("kcal", "500");
  fireEvent.click(button("Hinzufügen"));
  await waitFor(async () => expect((await db.intake.toArray())[0]?.logicalDate).toBe(before(3)));
  fireEvent.click(screen.getByRole("link", { name: "Tagescheck" }));
  expect(await screen.findByText("Ungültig (zählt nicht)")).toBeTruthy();
  expect(screen.getByText(/liegt unter der Mindestzufuhr/)).toBeTruthy();

  location.hash = "#/tagescheck?tag=2026-13-99";
  expect(await screen.findByText("Heute – zählt ab 03:00")).toBeTruthy();
  location.hash = "#/tagescheck?tag=2020-01-01";
  await waitFor(() => expect(button("Voriger Tag").disabled).toBe(true));
});

it("Zielmarke und Einstellungen: Regler, Zielgewicht, Basisfaktor und Schritte-Sockel", async () => {
  await onboard();
  location.hash = "#/mehr/zielmarke";
  expect(await screen.findByText("Zieldefizit: 300 kcal pro Tag")).toBeTruthy();
  expect(screen.getByText("Erwarteter Verlust in 6 Monaten: ca. 7,1 kg (Schätzung)")).toBeTruthy();
  const slider = screen.getByLabelText<HTMLInputElement>("Zieldefizit");
  expect([slider.min, slider.max, slider.step]).toEqual(["100", "500", "25"]);
  const deficit = async () => (await db.settingsPeriods.toArray()).map((p) => p.targetDeficitKcal);
  // Ziehen ändert nur die Anzeige.
  fireEvent.input(slider, { target: { value: "500" } });
  expect(screen.getByText("Erwarteter Verlust in 6 Monaten: ca. 11,8 kg (Schätzung)")).toBeTruthy();
  expect(await deficit()).toEqual([300]);
  fireEvent.change(slider);
  await waitFor(async () => expect(await deficit()).toEqual([500]));

  const label = "Zielgewicht in kg (optional)";
  type(label, "59,9");
  fireEvent.click(button("Übernehmen"));
  expect(screen.getByText("Bitte einen Wert ab 60,0 kg eingeben")).toBeTruthy();
  type(label, "75");
  fireEvent.click(button("Übernehmen"));
  expect(await screen.findByText("Gespeichert")).toBeTruthy();
  await waitFor(() => expect(screen.getByLabelText<HTMLInputElement>(label).value).toBe("75,0"));
  type(label, "");
  fireEvent.click(button("Übernehmen"));
  expect(await screen.findByText("Kein Zielgewicht gesetzt")).toBeTruthy();

  location.hash = "#/mehr/einstellungen";
  expect(await screen.findByText("1,20")).toBeTruthy();
  fireEvent.click(button("Basisfaktor erhöhen"));
  fireEvent.click(button("Basisfaktor erhöhen"));
  expect(await screen.findByText("1,30")).toBeTruthy();
  fireEvent.click(button("Schritte-Sockel verringern"));
  expect(await screen.findByText("2.500")).toBeTruthy();
});

it("Wochenauswertung und Streak nach einem Nachtrag", async () => {
  await onboard();
  expect(screen.queryByText("Streak")).toBeNull();
  const settings = (await db.kv.get("app"))!.value as { startDate: string };
  const before = (n: number) => new Date(Date.parse(settings.startDate) - n * 864e5).toISOString().slice(0, 10);
  const yesterday = before(1);
  await db.kv.put({ key: "app", value: { ...settings, startDate: before(9) } });
  expect(await screen.findByRole("img", { name: "Streak 0 Tage, nächstes Ziel 3 Tage" })).toBeTruthy();
  location.hash = `#/mahlzeiten?tag=${yesterday}`;
  await screen.findByRole("button", { name: "Hinzufügen" });
  type("Name", "Essen");
  type("kcal", "2082");
  fireEvent.click(button("Hinzufügen"));
  await waitFor(async () => expect(await db.intake.count()).toBe(1));
  fireEvent.click(screen.getByRole("link", { name: "Start" }));
  expect(await screen.findByRole("img", { name: "Streak 1 Tag, nächstes Ziel 3 Tage" })).toBeTruthy();
  expect(screen.getByText(/^Gestern .*±0/)).toBeTruthy();

  fireEvent.click(screen.getByRole("link", { name: /^Diese Woche/ }));
  await screen.findByRole("heading", { name: "Wochen" });
  expect(await screen.findByText("Soll: −300 kcal")).toBeTruthy();
  expect(screen.getByText("Differenz zum Plan +300 kcal (weniger Defizit als geplant)")).toBeTruthy();
  fireEvent.click(screen.getByRole("link", { name: /, ausgeglichen$/ }));
  expect(await screen.findByText("Zählt in der Auswertung")).toBeTruthy();
  expect(location.hash).toBe(`#/tagescheck?tag=${yesterday}`);
});

it("Seitenwechsel: Titel und Fokus auf der Überschrift; ein Dialog gibt den Fokus zurück", async () => {
  await onboard();
  expect(document.title).toBe("Start – Kilocoach");
  fireEvent.click(screen.getByRole("link", { name: "Gewicht" }));
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Gewicht" })));
  expect(document.title).toBe("Gewicht – Kilocoach");
  const add = await screen.findByRole("button", { name: "Gewicht erfassen" });
  add.focus();
  fireEvent.click(add);
  fireEvent.click(await screen.findByRole("button", { name: "Abbrechen" }));
  await waitFor(() => expect(document.activeElement).toBe(add));
});
