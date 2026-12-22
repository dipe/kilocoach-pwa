// Portiert aus CompleteOnboardingTest und UpdateProfileTest.
import "fake-indexeddb/auto";
import { beforeEach, expect, it } from "vitest";
import type { ProfileInput } from "../domain/profile";
import { KilocoachDb, loadSettings } from "./db";
import { completeOnboarding, updateProfile } from "./profile";

const now = Date.parse("2026-06-02T00:30:00Z"); // 02:30 Berlin, logischer Tag 2026-06-01
const iso = new Date(now).toISOString();
const day = "2026-06-01";
const input: ProfileInput = { heightCm: 180, birthYear: 1986, sex: "MALE", weightKg: 80 };
let n = 0;
let database: KilocoachDb;
beforeEach(() => { database = new KilocoachDb(`profile-${n++}`); });
const ctx = (at = now) => ({ database, now: at, zone: "Europe/Berlin" });

it("Onboarding legt Messung, Starttag, Periode und Profil an", async () => {
  await completeOnboarding(input, ctx());
  expect(await database.weights.toArray()).toMatchObject([{ kg: 80, logicalDate: day, timestamp: iso }]);
  expect(await loadSettings(database)).toMatchObject({ startDate: day, updatedAt: iso, stepBaseline: 3000 });
  expect(await database.settingsPeriods.toArray()).toMatchObject([{ validFrom: day, baseFactor: 1.2, targetDeficitKcal: 300 }]);
  expect(await database.profile.toArray()).toMatchObject([{ createdDate: day, heightCm: 180, birthYear: 1986, sex: "MALE" }]);
});

it("Wiederholung erzeugt nichts doppelt", async () => {
  await completeOnboarding(input, ctx());
  await completeOnboarding({ ...input, weightKg: 79 }, ctx());
  expect((await database.weights.toArray()).map((w) => w.kg)).toEqual([79]);
  expect(await database.settingsPeriods.count()).toBe(1);
  expect(await database.profile.count()).toBe(1);
});

it("ungültige Eingabe schreibt nichts", async () => {
  await expect(completeOnboarding({ ...input, heightCm: 250 }, ctx())).rejects.toThrow(RangeError);
  expect(await database.weights.count()).toBe(0);
});

it("Profil bearbeiten: id und createdDate bleiben, ohne Änderung wird nicht geschrieben", async () => {
  await completeOnboarding(input, ctx());
  const before = (await database.profile.toArray())[0]!;
  const later = now + 86_400_000;
  await updateProfile({ heightCm: 180, birthYear: 1986, sex: "MALE" }, ctx(later));
  expect((await database.profile.toArray())[0]).toEqual(before);
  await updateProfile({ heightCm: 175, birthYear: 1985, sex: "FEMALE" }, ctx(later));
  expect(await database.profile.toArray()).toEqual([
    { ...before, heightCm: 175, birthYear: 1985, sex: "FEMALE", updatedAt: new Date(later).toISOString() },
  ]);
});

it("Profil bearbeiten: ungültig oder ohne Profil wirft", async () => {
  await expect(updateProfile({ heightCm: 180, birthYear: 1986, sex: "MALE" }, ctx())).rejects.toThrow("Kein Profil");
  await expect(updateProfile({ heightCm: 100, birthYear: 1986, sex: "MALE" }, ctx())).rejects.toThrow(RangeError);
  await expect(updateProfile({ heightCm: 180, birthYear: 2020, sex: "MALE" }, ctx())).rejects.toThrow(RangeError);
});
