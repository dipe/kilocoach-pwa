// @vitest-environment jsdom
// Ablauf in der Oberfläche: Onboarding ausfüllen, Startseite, Mehr → Profil, bearbeiten.
import "fake-indexeddb/auto";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { App } from "./App";
import { db } from "./data/db";

vi.mock("virtual:pwa-register/react", () => ({
  useRegisterSW: () => ({ needRefresh: [false, () => {}], offlineReady: [false, () => {}], updateServiceWorker: async () => {} }),
}));

beforeEach(async () => {
  // jsdom kennt modale Dialoge nicht.
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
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
  await screen.findByRole("heading", { name: "Start" });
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
