// Gespeicherte Modelle, deckungsgleich mit dem JSON-Backup (Schema 1) des Android-Originals,
// damit Sicherungen in beide Richtungen austauschbar sind. Zeitstempel sind ISO-8601-Strings (UTC).

import type { Sex } from "./energy";
import type { LogicalDate } from "./time";

export type Iso = string;

interface Base { id: string; updatedAt: Iso }

export interface Profile extends Base { heightCm: number; birthYear: number; sex: Sex; createdDate: LogicalDate }

export interface WeightMeasurement extends Base { logicalDate: LogicalDate; timestamp: Iso; kg: number }

export type IntakeSource = "MANUAL" | "DISH" | "PHOTO_AI" | "BARCODE" | "DRINK";

export type KcalSource = "BLS" | "AI" | "USER";
export type PortionChoice = "SMALL" | "MEDIUM" | "LARGE" | "ADJUSTED";

export interface MealComponent {
  id: string;
  name: string;
  grams: number;
  kcalPer100g: number;
  locked: boolean;
  source: KcalSource;
  blsCode: string | null;
}

/** Zusammensetzung einer Mahlzeit (D-90), so wie sie gespeichert und gesichert wird. */
export interface MealComposition {
  name: string;
  components: MealComponent[];
  totalGrams: number;
  portion: PortionChoice;
  baseline: { components: MealComponent[]; totalGrams: number };
  editable: boolean;
  fallbackKcal: number | null;
  portionFactor: number;
}

export interface IntakeEntry extends Base {
  logicalDate: LogicalDate;
  timestamp: Iso;
  name: string;
  kcal: number;
  source: IntakeSource;
  dishId?: string | null;
  drinkTypeId?: string | null;
  liters?: number | null;
  /** Bestandteile eines Foto-Eintrags (D-90). */
  composition?: MealComposition | null;
  /** Klickzähler: ml → Anzahl (D-101). */
  drinkTaps?: Record<string, number> | null;
}

export type DishOrigin = "MANUAL" | "PHOTO" | "BARCODE";

export interface Dish extends Base {
  name: string;
  kcal: number;
  lastUsedAt?: Iso | null;
  composition?: MealComposition | null;
  origin: DishOrigin;
  favorite: boolean;
}

export interface DrinkType extends Base { name: string; kcalPerLiter: number; amountsMl: number[]; favorite: boolean }

export interface ActivityType extends Base { name: string; met: number | null; hcExerciseType?: number | null }

export type ActivitySource = "MANUAL" | "HEALTH_CONNECT";

export interface ActivityEntry extends Base {
  logicalDate: LogicalDate;
  typeId: string;
  durationMin: number;
  distanceKm?: number | null;
  source: ActivitySource;
  sourceApp?: string | null;
  externalId?: string | null;
  excluded: boolean;
  steps?: number | null;
}

export interface DayRecord extends Base { logicalDate: LogicalDate; closed: boolean; closedAt?: Iso | null }

export interface SettingsPeriod extends Base { validFrom: LogicalDate; baseFactor: number; targetDeficitKcal: number }

export interface AppSettings {
  updatedAt: Iso;
  startDate: LogicalDate | null;
  targetWeightKg: number | null;
  divergenceThresholdKg: number;
  portionFactorSmall: number;
  portionFactorLarge: number;
  eveningReminderEnabled: boolean;
  eveningReminderTime: string;
  stepBaseline: number;
}

export const DEFAULT_SETTINGS: AppSettings = {
  updatedAt: new Date(0).toISOString(),
  startDate: null,
  targetWeightKg: null,
  divergenceThresholdKg: 1.0,
  portionFactorSmall: 0.75,
  portionFactorLarge: 1.25,
  eveningReminderEnabled: true,
  eveningReminderTime: "22:00",
  stepBaseline: 3000,
};
