// Erwartungswerte aus ProfileValidatorTest, ProfileOverviewTest, ProfileFormTest, CompleteOnboardingTest und FormattingTest.
import { describe, expect, it } from "vitest";
import { formatDate, formatKcal, formatKg, formatOneDecimal, formatWeeklyChange, parseDecimalDe } from "./format";
import type { Profile, WeightMeasurement } from "./model";
import {
  EMPTY_PROFILE_FORM, type ProfileForm, type ProfileInput, birthYearRange, evaluateProfileDataForm, evaluateProfileForm, initialDeficit,
  profileOverview, validateProfile,
} from "./profile";
import { type LogicalDate, parseDate } from "./time";

const d1 = parseDate("2026-06-01");
const d3 = parseDate("2026-06-03");

describe("Format", () => {
  it("kcal", () => {
    expect([1530, 0, -1530, 1_000_000, 999].map((v) => formatKcal(v))).toEqual(["1.530 kcal", "0 kcal", "−1.530 kcal", "1.000.000 kcal", "999 kcal"]);
    expect([-240, 30, 0].map((v) => formatKcal(v, true))).toEqual(["−240 kcal", "+30 kcal", "0 kcal"]);
  });
  it("kg, BMI, Datum", () => {
    expect([formatKg(79), formatOneDecimal(24.383), formatOneDecimal(24.69), formatDate(d1)]).toEqual(["79,0 kg", "24,4", "24,7", "01.06.2026"]);
  });
  it("Wochenveränderung", () => {
    expect([-0.4, 0.05, -0.004, 0, null].map(formatWeeklyChange)).toEqual(["−0,40 kg/Woche", "+0,05 kg/Woche", "0,00 kg/Woche", "0,00 kg/Woche", "–"]);
  });
  it("Dezimalzahlen lesen", () => {
    expect(["80,5", "80.5", "80", " 80,5 ", "-3,5", ",5", "5,"].map(parseDecimalDe)).toEqual([80.5, 80.5, 80, 80.5, -3.5, 0.5, 5]);
    for (const bad of ["", "8,0,1", "abc", "1,2.3", "   ", "-", ",", "1.234,5", "+5", "8e2", "--5"]) expect(parseDecimalDe(bad)).toBeNull();
  });
});

describe("Prüfung", () => {
  const errors = (change: Partial<{ [K in keyof ProfileInput]: ProfileInput[K] | null }> = {}, today: LogicalDate = d1) =>
    validateProfile({ heightCm: 180, birthYear: 1986, sex: "MALE", weightKg: 80, ...change }, today);

  it("Grenzen", () => {
    expect(errors()).toEqual({});
    for (const heightCm of [120, 230]) expect(errors({ heightCm })).toEqual({});
    for (const heightCm of [119, 231]) expect(errors({ heightCm })).toEqual({ heightCm: "OUT_OF_RANGE" });
    for (const weightKg of [30, 300]) expect(errors({ weightKg })).toEqual({});
    for (const weightKg of [29.9, 300.1]) expect(errors({ weightKg })).toEqual({ weightKg: "OUT_OF_RANGE" });
    for (const birthYear of [2012, 1926]) expect(errors({ birthYear })).toEqual({});
    for (const birthYear of [2013, 1925]) expect(errors({ birthYear })).toEqual({ birthYear: "OUT_OF_RANGE" });
    expect(birthYearRange(2026)).toEqual({ min: 1926, max: 2012 });
  });
  it("fehlend und unlesbar", () => {
    expect(errors({ heightCm: null, birthYear: null, sex: null, weightKg: null })).toEqual({
      heightCm: "REQUIRED", birthYear: "REQUIRED", sex: "REQUIRED", weightKg: "REQUIRED",
    });
    expect(errors({ heightCm: 180.5, birthYear: 1986.5, weightKg: NaN })).toEqual({ heightCm: "INVALID", birthYear: "INVALID", weightKg: "INVALID" });
  });
  it("Alter richtet sich nach dem logischen Tag", () => {
    const newYear = parseDate("2027-01-01");
    expect(errors({ birthYear: 2012 }, newYear)).toEqual({});
    expect(errors({ birthYear: 1926 }, newYear)).toEqual({ birthYear: "OUT_OF_RANGE" });
  });
});

describe("Formular", () => {
  const valid: ProfileForm = { heightCm: "180", birthYear: "1986", sex: "MALE", weightKg: "80,5" };
  const run = (change: Partial<ProfileForm>) => evaluateProfileForm({ ...valid, ...change }, d1);
  it("gültig mit Komma und Punkt", () => {
    expect(run({}).input).toEqual({ heightCm: 180, birthYear: 1986, sex: "MALE", weightKg: 80.5 });
    expect(run({ weightKg: "80.5" }).input?.weightKg).toBe(80.5);
  });
  it("Fehler blockieren", () => {
    expect(run({ weightKg: "80,5kg" })).toEqual({ errors: { weightKg: "INVALID" }, input: null });
    expect(run({ weightKg: "" })).toEqual({ errors: { weightKg: "REQUIRED" }, input: null });
    expect(run({ heightCm: "250" }).errors).toEqual({ heightCm: "OUT_OF_RANGE" });
    expect(run({ heightCm: "180,5" }).errors).toEqual({ heightCm: "INVALID" });
    expect(run({ sex: null }).input).toBeNull();
    expect(evaluateProfileForm(EMPTY_PROFILE_FORM, d1).input).toBeNull();
  });
  it("Bearbeiten ignoriert das Gewicht", () => {
    expect(evaluateProfileDataForm({ ...valid, weightKg: "" }, d1)).toEqual({ errors: {}, input: { heightCm: 180, birthYear: 1986, sex: "MALE" } });
  });
});

it("Zieldefizit beim Start", () => {
  expect(initialDeficit({ valueKcal: 75, locked: true })).toBe(0);
  expect([500, 125, 100].map((valueKcal) => initialDeficit({ valueKcal, locked: false }))).toEqual([300, 125, 100]);
});

describe("Anzeigewerte", () => {
  const m = (date: LogicalDate, kg: number): WeightMeasurement => ({ id: date, updatedAt: "", logicalDate: date, timestamp: `${date}T08:00:00.000Z`, kg });
  const man: Profile = { id: "p", updatedAt: "", heightCm: 180, birthYear: 1986, sex: "MALE", createdDate: d1 };
  it("Mann 80 kg, 40 Jahre", () => {
    const o = profileOverview(man, [m(d1, 80)], d1, d1)!;
    expect(o).toMatchObject({ age: 40, bmrKcal: 1730, currentKg: 80, trendKg: 80, start: { kg: 80, date: d1 } });
    expect(o.currentBmi).toBeCloseTo(24.69, 2);
  });
  it("Frau 65 kg, 30 Jahre", () => {
    const o = profileOverview({ ...man, heightCm: 165, birthYear: 1996, sex: "FEMALE" }, [m(d1, 65)], d1, d1)!;
    expect(o).toMatchObject({ age: 30, bmrKcal: 1370 });
    expect(o.currentBmi).toBeCloseTo(23.875, 2);
  });
  it("Trend und Ist unabhängig von der Reihenfolge", () => {
    for (const ms of [[m(d1, 80), m(d3, 79)], [m(d3, 79), m(d1, 80)]]) {
      const o = profileOverview(man, ms, d1, d3)!;
      expect(o.trendKg).toBeCloseTo(79.81, 2);
      expect(o).toMatchObject({ bmrKcal: 1728, currentKg: 79, start: { kg: 80 } });
      expect(o.currentBmi).toBeCloseTo(24.383, 3);
    }
  });
  it("ohne Messung (am Starttag)", () => {
    expect(profileOverview(man, [], d1, d1)).toBeNull();
    expect(profileOverview(man, [m(d3, 79)], d1, d3)!.start).toBeNull();
  });
});
