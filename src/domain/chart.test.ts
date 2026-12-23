// Portiert aus ChartScaleTest, ChartRangeTest, WeightChartTest und ForecastTextTest.
import { describe, expect, it } from "vitest";
import { CHART_RANGES, dayTicks, formatChartDay, formatChartKg, mapTo, niceTicks, rangeStart, safeRange, weightChart } from "./chart";
import type { DaySummary } from "./balance";
import { FORECAST_MAX_DAYS, actualForecast, forecastLines, planForecast } from "./forecast";
import { daysBetween, minusDays, minusMonths, parseDate as d, plusDays } from "./time";

const today = d("2026-12-03");
const m = (date: string, kg: number, time = "08:00") => ({ logicalDate: d(date), timestamp: `${date}T${time}:00.000Z`, kg });

describe("Achsen", () => {
  it.each([
    [78.2, 81.7, [78, 79, 80, 81, 82]],
    [70, 90, [70, 75, 80, 85, 90]],
    [80, 80, [79, 80, 81]],
    [79.1, 80.9, [79, 79.5, 80, 80.5, 81]],
    [0, 0.3, [0, 0.1, 0.2, 0.3]],
  ])("%d bis %d", (lo, hi, expected) => expect(niceTicks(lo, hi, 5)).toEqual(expected));

  it("höchstens 5 Werte, alle Daten umfasst", () => {
    for (let i = 0; i < 2000; i++) {
      const lo = 30 + ((i * 7919) % 2700) / 10;
      const hi = lo + ((i * 104729) % 1500) / 10 + 0.1;
      const t = niceTicks(lo, hi, 5);
      expect(t.length).toBeLessThanOrEqual(5);
      expect(t[0]!).toBeLessThanOrEqual(lo + 1e-6);
      expect(t.at(-1)!).toBeGreaterThanOrEqual(hi - 1e-6);
    }
  });

  it("Abbildung und Bereich", () => {
    expect(mapTo(80, 78, 82, 400)).toBe(200);
    expect(mapTo(5, 5, 5, 400)).toBe(200);
    expect(safeRange(10, 10)).toEqual([9, 11]);
    expect(safeRange(1, 2)).toEqual([1, 2]);
  });

  it("Beschriftungen", () => {
    expect(formatChartKg(79.5, 0.5)).toBe("79,5");
    expect(formatChartKg(80, 1)).toBe("80");
    expect(formatChartDay(today, 28)).toBe("03.12.");
    expect(formatChartDay(today, 400)).toBe("03.12.26");
  });

  it.each([7, 14, 28, 91, 400, 2, 1, 0])("Tage der x-Achse bei %d Tagen", (span) => {
    const from = minusDays(today, span);
    const t = dayTicks(from, today);
    expect(t.length).toBeGreaterThanOrEqual(1);
    expect(t.length).toBeLessThanOrEqual(5);
    expect(t.at(-1)).toBe(today);
    expect(t[0]! >= from).toBe(true);
  });
});

it("Zeiträume", () => {
  const first = d("2026-08-01");
  expect(CHART_RANGES.map((r) => rangeStart(r.key, today, first))).toEqual(["2026-11-26", "2026-11-19", "2026-11-05", "2026-09-03", first]);
  expect(rangeStart("ALL", today, null)).toBe(today);
});

it("Monate zurück, am Monatsende begrenzt", () => {
  expect(minusMonths(d("2026-05-31"), 3)).toBe("2026-02-28");
  expect(minusMonths(d("2028-05-31"), 3)).toBe("2028-02-29");
  expect(minusMonths(d("2026-02-15"), 3)).toBe("2025-11-15");
});

describe("Gewichtsdiagramm", () => {
  it("zeigt nur Messungen im Zeitraum", () => {
    const all = [m("2026-11-20", 80), m("2026-10-01", 82)];
    expect(weightChart("4W", today, all)!.points).toEqual([{ date: "2026-11-20", kg: 80 }]);
    expect(weightChart("ALL", today, all)!.points.map((p) => p.kg)).toEqual([82, 80]);
    expect(weightChart("1W", today, all)).toBeNull();
    expect(weightChart("ALL", today, [])).toBeNull();
  });

  it("Trend beginnt am linken Rand und passt in die y-Achse", () => {
    const c = weightChart("1W", today, [m("2026-11-01", 82), m("2026-12-01", 80)])!;
    expect(c.points).toHaveLength(1);
    expect(c.trend[0]).toEqual({ date: "2026-11-26", trendKg: 82 });
    expect(c.trend).toHaveLength(2);
    expect(c.yTicks.at(-1)).toBeGreaterThanOrEqual(82);
    expect(c.yTicks[0]).toBeLessThanOrEqual(80);
    expect(c.lastTrendKg).toBe(c.trend[1]!.trendKg);
  });

  it("kein doppelter Punkt, wenn am ersten Tag gemessen wurde", () => {
    const c = weightChart("1W", today, [m("2026-11-01", 82), m("2026-11-26", 80)])!;
    expect(c.trend.map((p) => p.date)).toEqual(["2026-11-26"]);
  });

  it("eine einzelne Messung: ein Tag, Beschriftung stimmt mit dem Wert überein", () => {
    const c = weightChart("ALL", today, [m("2026-12-03", 79.6)])!;
    expect(c.xTicks).toEqual([today]);
    expect(c.yTicks).toEqual([79, 79.5, 80, 80.5]);
  });

  it("mehrere Messungen eines Tages nach Uhrzeit", () => {
    const c = weightChart("1W", today, [m("2026-12-03", 80, "20:00"), m("2026-12-03", 79, "07:00")])!;
    expect(c.points.map((p) => p.kg)).toEqual([79, 80]);
    expect(c.trend).toEqual([{ date: today, trendKg: 79.5 }]);
  });

  it.each([
    ["im Bereich", 81, "INSIDE", [80, 80.5, 81, 81.5, 82]],
    ["knapp darunter: Achse wächst mit", 78.2, "INSIDE", [78, 79, 80, 81, 82]],
    ["genau doppelte Höhe", 78, "INSIDE", [78, 79, 80, 81, 82]],
    ["zu weit unten: Achse bleibt", 70, "BELOW", [80, 80.5, 81, 81.5, 82]],
    ["zu weit oben: Achse bleibt", 95, "ABOVE", [80, 80.5, 81, 81.5, 82]],
  ])("Zielgewicht %s", (_, kg, place, yTicks) => {
    const all = [m("2026-12-01", 82), m("2026-12-03", 80)];
    expect(weightChart("1W", today, all, kg)).toMatchObject({ target: { kg, place }, yTicks });
    expect(weightChart("1W", today, all)!.target).toBeNull();
  });
});

describe("Texte der Prognose", () => {
  const plan = { kind: "ON_DATE", date: d("2027-02-18"), days: 77 } as const;
  const P = "Plan: Zielgewicht voraussichtlich am 18.02.2027 (Schätzung)";
  const range = { kind: "RANGE", mid: d("2027-01-03"), earliest: d("2027-01-01"), latest: d("2027-01-06") } as const;
  it.each([
    [plan, range, [P, "Aktueller Verlauf: 03.01.2027, möglich zwischen 01.01.2027 und 06.01.2027 (Schätzung)"]],
    [plan, { ...range, latest: null }, [P, "Aktueller Verlauf: 03.01.2027, frühestens am 01.01.2027 (Schätzung)"]],
    [plan, { kind: "TOO_LITTLE_DATA" } as const, [P, "Aktueller Verlauf: zu wenig Daten, mindestens 7 abgeschlossene Tage"]],
    [null, { kind: "NOT_REACHABLE" } as const, ["Zielgewicht bei aktuellem Verlauf nicht erreichbar"]],
    [{ kind: "REACHED" } as const, { kind: "REACHED" } as const, ["Zielgewicht laut Trend erreicht"]],
    [null, { kind: "REACHED" } as const, ["Zielgewicht laut Trend erreicht"]],
  ])("%#", (p, actual, expected) => expect(forecastLines({ kind: "RESULT", plan: p, actual })).toEqual(expected));
  it("ohne Ziel oder Messung leer", () => {
    expect(forecastLines({ kind: "NO_TARGET" })).toEqual([]);
    expect(forecastLines({ kind: "NO_MEASUREMENT" })).toEqual([]);
  });
});

describe("Prognose höchstens 100 Jahre voraus", () => {
  const days = (...b: number[]) => b.map((balance, i) => ({ date: minusDays(today, i + 1), balance, status: "CLOSED" }) as DaySummary);
  it("Defizit nahe 0 gilt als nicht erreichbar", () => {
    expect(actualForecast(days(...Array(8).fill(-0.001)), 80, 70, today)).toEqual({ kind: "NOT_REACHABLE" });
    expect(planForecast(300, 50, 50, today)).toBeNull();
  });
  it("nur das späteste Datum zu weit weg: offen nach hinten", () => {
    const r = actualForecast(days(-200, 0, -200, 0, -200, 0, -200, 10), 80, 70, today);
    expect(r.kind).toBe("RANGE");
    // Standardfehler dicht unter dem Mittel: spätestes Datum läge Jahrhunderte voraus.
    const b = [-100, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5];
    const mean = b.reduce((a, x) => a + x) / 7;
    const se = Math.sqrt(b.reduce((s, x) => s + (x - mean) ** 2, 0) / 6 / 7);
    const shifted = b.map((x) => x - mean - se - 0.1);
    const far = actualForecast(days(...shifted), 80, 70, today);
    expect(far).toMatchObject({ kind: "RANGE", latest: null });
    expect(far.kind === "RANGE" && daysBetween(today, far.mid)).toBeLessThan(FORECAST_MAX_DAYS);
    expect(far.kind === "RANGE" && far.earliest <= far.mid && far.earliest > plusDays(today, 0)).toBe(true);
  });
});
