// Lädt die Prognose des Zielgewichts, portiert aus ObserveForecast.

import { settingsAt } from "../domain/balance";
import { FORECAST_WINDOW_DAYS, type ForecastState, actualForecast, planForecast } from "../domain/forecast";
import { type LogicalDate, minusDays } from "../domain/time";
import { trendAt, trendSeries } from "../domain/weight";
import { loadDaySummaries } from "./days";
import { db, loadSettings } from "./db";

export async function loadForecast(today: LogicalDate, { database = db } = {}): Promise<ForecastState> {
  const targetKg = (await loadSettings(database))?.targetWeightKg ?? null;
  if (targetKg === null) return { kind: "NO_TARGET" };
  const trendKg = trendAt(today, trendSeries(await database.weights.toArray()));
  if (trendKg === null) return { kind: "NO_MEASUREMENT" };
  const deficit = settingsAt(today, await database.settingsPeriods.toArray())?.targetDeficitKcal ?? 0;
  const days = await loadDaySummaries(minusDays(today, FORECAST_WINDOW_DAYS), minusDays(today, 1), today, { database });
  return { kind: "RESULT", plan: planForecast(trendKg, targetKg, deficit, today), actual: actualForecast(days, trendKg, targetKg, today) };
}
