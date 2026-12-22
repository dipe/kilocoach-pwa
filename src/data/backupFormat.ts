// Dateiformat der Sicherung (JSON-Schema 1 des Android-Originals): Lesen mit Prüfung, Schreiben, Migrationskette.
// Portiert aus core-data/backup (BackupDto, DtoMapper, BackupValidator, MigrationChain) und codec/CompositionCodec.
// Der API-Key gehört nie in eine Sicherung (D-14); er kommt hier deshalb gar nicht vor.

import { DEFAULT_ML, type DrinkTaps, normalizeTaps, sanitizeAmounts } from "../domain/intake";
import {
  type ActivityEntry, type ActivityType, type AppSettings, type DayRecord, type Dish, type DrinkType, type IntakeEntry, type Iso,
  type MealComponent, type MealComposition, type Profile, type SettingsPeriod, type WeightMeasurement, DEFAULT_SETTINGS,
} from "../domain/model";
import { coerceReminderTime, snapStepBaseline } from "../domain/settings";
import { type LogicalDate, parseDate } from "../domain/time";
import { fixOrphans } from "./backupMerge";

export const CURRENT_SCHEMA_VERSION = 1;

export type BackupErrorCode =
  | "NOT_JSON" | "MISSING_SCHEMA_VERSION" | "NEWER_VERSION" | "UNKNOWN_VERSION" | "MISSING_FIELD" | "DUPLICATE_ID"
  | "NEGATIVE_KCAL" | "NON_POSITIVE_KG" | "UNKNOWN_ENUM_VALUE" | "INVALID_VALUE" | "MIGRATION_FAILED";
export interface BackupError { code: BackupErrorCode; detail?: string }

export type BackupWarningCode = "ORPHAN_DISH_ID" | "ORPHAN_DRINK_TYPE_ID" | "ORPHAN_ACTIVITY_TYPE_ID";
/** `detail` ist die id des betroffenen Eintrags. */
export interface BackupWarning { code: BackupWarningCode; detail: string }

/** Alle Daten einer Sicherung. `settings = null` heißt beim Schreiben „nicht ändern“. */
export interface BackupSnapshot {
  profile: Profile | null;
  weights: WeightMeasurement[];
  intake: IntakeEntry[];
  dishes: Dish[];
  drinkTypes: DrinkType[];
  activityTypes: ActivityType[];
  activities: ActivityEntry[];
  dayRecords: DayRecord[];
  settings: AppSettings | null;
  settingsPeriods: SettingsPeriod[];
}

// ---- Einheitliche Form ----
// Optionale Felder werden zu null und Zeitstempel zu Millisekunden-ISO. So lassen sich lokale und importierte
// Datensätze vergleichen, und die Datei enthält wie im Original immer alle Felder in fester Reihenfolge.

const iso = (s: Iso): Iso => {
  const ms = Date.parse(s);
  return Number.isNaN(ms) ? s : new Date(ms).toISOString();
};
const isoOrNull = (s: Iso | null | undefined): Iso | null => (s == null ? null : iso(s));

export const canonical = {
  profile: (p: Profile): Profile => ({
    id: p.id, updatedAt: iso(p.updatedAt), heightCm: p.heightCm, birthYear: p.birthYear, sex: p.sex, createdDate: p.createdDate,
  }),
  weight: (w: WeightMeasurement): WeightMeasurement => ({
    id: w.id, updatedAt: iso(w.updatedAt), logicalDate: w.logicalDate, timestamp: iso(w.timestamp), kg: w.kg,
  }),
  intake: (e: IntakeEntry): IntakeEntry => {
    const taps = normalizeTaps(e.drinkTaps ?? {});
    return {
      id: e.id, updatedAt: iso(e.updatedAt), logicalDate: e.logicalDate, timestamp: iso(e.timestamp), name: e.name, kcal: e.kcal,
      source: e.source, dishId: e.dishId ?? null, drinkTypeId: e.drinkTypeId ?? null, liters: e.liters ?? null,
      composition: readComposition(e.composition), drinkTaps: Object.keys(taps).length > 0 ? taps : null,
    };
  },
  dish: (d: Dish): Dish => ({
    id: d.id, updatedAt: iso(d.updatedAt), name: d.name, kcal: d.kcal, lastUsedAt: isoOrNull(d.lastUsedAt),
    composition: readComposition(d.composition), origin: d.origin, favorite: d.favorite,
  }),
  drinkType: (d: DrinkType): DrinkType => ({
    id: d.id, updatedAt: iso(d.updatedAt), name: d.name, kcalPerLiter: d.kcalPerLiter, amountsMl: sanitizeAmounts(d.amountsMl), favorite: d.favorite,
  }),
  activityType: (t: ActivityType): ActivityType => ({
    id: t.id, updatedAt: iso(t.updatedAt), name: t.name, met: t.met, hcExerciseType: t.hcExerciseType ?? null,
  }),
  activity: (a: ActivityEntry): ActivityEntry => ({
    id: a.id, updatedAt: iso(a.updatedAt), logicalDate: a.logicalDate, typeId: a.typeId, durationMin: a.durationMin,
    distanceKm: a.distanceKm ?? null, source: a.source, sourceApp: a.sourceApp ?? null, externalId: a.externalId ?? null,
    excluded: a.excluded, steps: a.steps ?? null,
  }),
  dayRecord: (r: DayRecord): DayRecord => ({
    id: r.id, updatedAt: iso(r.updatedAt), logicalDate: r.logicalDate, closed: r.closed, closedAt: isoOrNull(r.closedAt),
  }),
  settings: (s: AppSettings): AppSettings => ({
    updatedAt: iso(s.updatedAt), startDate: s.startDate, targetWeightKg: s.targetWeightKg, divergenceThresholdKg: s.divergenceThresholdKg,
    portionFactorSmall: s.portionFactorSmall, portionFactorLarge: s.portionFactorLarge, eveningReminderEnabled: s.eveningReminderEnabled,
    eveningReminderTime: coerceReminderTime(s.eveningReminderTime), stepBaseline: snapStepBaseline(s.stepBaseline),
  }),
  period: (p: SettingsPeriod): SettingsPeriod => ({
    id: p.id, updatedAt: iso(p.updatedAt), validFrom: p.validFrom, baseFactor: p.baseFactor, targetDeficitKcal: p.targetDeficitKcal,
  }),
};

// ---- Schreiben ----

const ISO_KEYS = new Set(["updatedAt", "timestamp", "lastUsedAt", "closedAt", "exportedAt"]);
const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const byId = (a: { id: string }, b: { id: string }) => cmp(a.id, b.id);
const byDate = (a: { id: string; logicalDate: string }, b: { id: string; logicalDate: string }) => cmp(a.logicalDate, b.logicalDate) || byId(a, b);

/** Erzeugt die Datei: deterministisch sortiert (Datum, dann id), Einrückung und Zeitstempel wie im Original. */
export function encodeBackup(s: BackupSnapshot & { settings: AppSettings }, exportedAtMs: number): string {
  const file = {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    exportedAt: new Date(exportedAtMs).toISOString(),
    data: {
      profile: s.profile && canonical.profile(s.profile),
      weights: s.weights.map(canonical.weight).sort(byDate),
      intake: s.intake.map(canonical.intake).sort(byDate),
      dishes: s.dishes.map(canonical.dish).sort(byId),
      drinkTypes: s.drinkTypes.map(canonical.drinkType).sort(byId),
      activityTypes: s.activityTypes.map(canonical.activityType).sort(byId),
      activities: s.activities.map(canonical.activity).sort(byDate),
      dayRecords: s.dayRecords.map(canonical.dayRecord).sort(byDate),
      settings: canonical.settings(s.settings),
      settingsPeriods: s.settingsPeriods.map(canonical.period).sort((a, b) => cmp(a.validFrom, b.validFrom) || byId(a, b)),
    },
  };
  // java.time.Instant lässt ".000" weg.
  return JSON.stringify(file, (key, v) => (ISO_KEYS.has(key) && typeof v === "string" ? v.replace(".000Z", "Z") : v), 4);
}

// ---- Lesen: Struktur und Typen ----

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

class DecodeError extends Error {
  constructor(readonly code: BackupErrorCode, readonly detail: string) { super(detail); }
}

const INT_MAX = 2_147_483_647;
const isInt = (v: unknown): v is number => Number.isInteger(v) && Math.abs(v as number) <= INT_MAX;
const isStr = (v: unknown): v is string => typeof v === "string";
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isBool = (v: unknown): v is boolean => typeof v === "boolean";

/** Typisierter Zugriff auf ein JSON-Objekt; der erste Verstoß bricht ab. Unbekannte Felder werden ignoriert. */
class Reader {
  private readonly o: Json;
  constructor(value: unknown, private readonly path: string) {
    if (!isObject(value)) throw new DecodeError("INVALID_VALUE", path);
    this.o = value;
  }
  private get<T>(key: string, is: (v: unknown) => v is T, fallback?: T): T {
    const v = this.o[key];
    if (v === undefined) {
      if (fallback !== undefined) return fallback;
      throw new DecodeError("MISSING_FIELD", `${this.path}.${key}`);
    }
    if (!is(v)) throw new DecodeError("INVALID_VALUE", `${this.path}.${key}`);
    return v;
  }
  private nullable<T>(key: string, is: (v: unknown) => v is T): T | null {
    return this.o[key] == null ? null : this.get(key, is);
  }
  str = (k: string, fallback?: string) => this.get(k, isStr, fallback);
  int = (k: string, fallback?: number) => this.get(k, isInt, fallback);
  num = (k: string, fallback?: number) => this.get(k, isNum, fallback);
  bool = (k: string, fallback?: boolean) => this.get(k, isBool, fallback);
  strN = (k: string) => this.nullable(k, isStr);
  intN = (k: string) => this.nullable(k, isInt);
  numN = (k: string) => this.nullable(k, isNum);
  raw = (k: string) => this.o[k];
  child = (k: string) => new Reader(this.get(k, isObject), `${this.path}.${k}`);
  list<T>(k: string, read: (r: Reader) => T): T[] {
    return this.get(k, Array.isArray as (v: unknown) => v is unknown[]).map((v, i) => read(new Reader(v, `${this.path}.${k}[${i}]`)));
  }
  ints = (k: string, fallback: readonly number[]) =>
    this.get(k, (v): v is readonly number[] => Array.isArray(v) && v.every(isInt), fallback);
  taps(k: string): DrinkTaps | null {
    return this.nullable(k, (v): v is DrinkTaps => isObject(v) && Object.values(v).every(isInt));
  }
}

/** Liest eine Zusammensetzung; Unlesbares (auch unbekannte Enum-Werte) ergibt null und nie einen Fehler (D-90). */
export function readComposition(value: unknown): MealComposition | null {
  if (value == null) return null;
  const pick = <T extends string>(text: string, allowed: readonly T[]): T => {
    if (!(allowed as readonly string[]).includes(text)) throw new DecodeError("UNKNOWN_ENUM_VALUE", text);
    return text as T;
  };
  const component = (r: Reader): MealComponent => ({
    id: r.str("id"), name: r.str("name"), grams: r.int("grams"), kcalPer100g: r.num("kcalPer100g"), locked: r.bool("locked", false),
    source: pick(r.str("source", "AI"), ["BLS", "AI", "USER"]), blsCode: r.strN("blsCode"),
  });
  try {
    const r = new Reader(value, "composition");
    const base = r.child("baseline");
    return {
      name: r.str("name"), components: r.list("components", component), totalGrams: r.int("totalGrams"),
      portion: pick(r.str("portion", "MEDIUM"), ["SMALL", "MEDIUM", "LARGE", "ADJUSTED"]),
      baseline: { components: base.list("components", component), totalGrams: base.int("totalGrams") },
      editable: r.bool("editable", true), fallbackKcal: r.intN("fallbackKcal"), portionFactor: r.num("portionFactor", 1),
    };
  } catch (e) {
    if (e instanceof DecodeError) return null;
    throw e;
  }
}

/** Datum, Zeitstempel und Enums sind hier noch ungeprüfte Strings, das übernimmt [convert]. */
function decode(root: Json) {
  const file = new Reader(root, "$");
  const d = file.child("data");
  const base = (r: Reader) => ({ id: r.str("id"), updatedAt: r.str("updatedAt") });
  const s = d.child("settings");
  return {
    exportedAt: file.str("exportedAt"),
    profile: d.raw("profile") == null ? null : ((r: Reader) => ({
      ...base(r), heightCm: r.int("heightCm"), birthYear: r.int("birthYear"), sex: r.str("sex"), createdDate: r.str("createdDate"),
    }))(d.child("profile")),
    weights: d.list("weights", (r) => ({ ...base(r), logicalDate: r.str("logicalDate"), timestamp: r.str("timestamp"), kg: r.num("kg") })),
    intake: d.list("intake", (r) => ({
      ...base(r), logicalDate: r.str("logicalDate"), timestamp: r.str("timestamp"), name: r.str("name"), kcal: r.int("kcal"),
      source: r.str("source"), dishId: r.strN("dishId"), drinkTypeId: r.strN("drinkTypeId"), liters: r.numN("liters"),
      composition: readComposition(r.raw("composition")), drinkTaps: r.taps("drinkTaps"),
    })),
    dishes: d.list("dishes", (r) => ({
      ...base(r), name: r.str("name"), kcal: r.int("kcal"), lastUsedAt: r.strN("lastUsedAt"),
      composition: readComposition(r.raw("composition")), origin: r.str("origin", "MANUAL"), favorite: r.bool("favorite", false),
    })),
    drinkTypes: d.list("drinkTypes", (r) => ({
      ...base(r), name: r.str("name"), kcalPerLiter: r.int("kcalPerLiter"), amountsMl: [...r.ints("amountsMl", DEFAULT_ML)],
      favorite: r.bool("favorite", false),
    })),
    activityTypes: d.list("activityTypes", (r) => ({
      ...base(r), name: r.str("name"), met: r.numN("met"), hcExerciseType: r.intN("hcExerciseType"),
    })),
    activities: d.list("activities", (r) => ({
      ...base(r), logicalDate: r.str("logicalDate"), typeId: r.str("typeId"), durationMin: r.int("durationMin"),
      distanceKm: r.numN("distanceKm"), source: r.str("source"), sourceApp: r.strN("sourceApp"), externalId: r.strN("externalId"),
      excluded: r.bool("excluded"), steps: r.intN("steps"),
    })),
    dayRecords: d.list("dayRecords", (r) => ({
      ...base(r), logicalDate: r.str("logicalDate"), closed: r.bool("closed"), closedAt: r.strN("closedAt"),
    })),
    settings: {
      updatedAt: s.str("updatedAt"), startDate: s.strN("startDate"), targetWeightKg: s.numN("targetWeightKg"),
      divergenceThresholdKg: s.num("divergenceThresholdKg"), portionFactorSmall: s.num("portionFactorSmall"),
      portionFactorLarge: s.num("portionFactorLarge"),
      eveningReminderEnabled: s.bool("eveningReminderEnabled", DEFAULT_SETTINGS.eveningReminderEnabled),
      eveningReminderTime: s.str("eveningReminderTime", DEFAULT_SETTINGS.eveningReminderTime),
      stepBaseline: s.int("stepBaseline", DEFAULT_SETTINGS.stepBaseline),
    },
    settingsPeriods: d.list("settingsPeriods", (r) => ({
      ...base(r), validFrom: r.str("validFrom"), baseFactor: r.num("baseFactor"), targetDeficitKcal: r.int("targetDeficitKcal"),
    })),
  };
}

// ---- Lesen: Werte ----

const INSTANT_RE = /^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/;

function checkedInstant(text: string): Iso | null {
  const m = INSTANT_RE.exec(text);
  if (!m || checkedDate(m[1]!) === null || Number.isNaN(Date.parse(text))) return null;
  return iso(text);
}

function checkedDate(text: string): LogicalDate | null {
  try {
    return parseDate(text);
  } catch {
    return null;
  }
}

/**
 * Prüft Werte und meldet Verstöße in [errors]. Datensätze mit unlesbarem Datum, Zeitstempel oder Enum entfallen;
 * Bereichsfehler und doppelte ids werden nur gemeldet.
 */
function convert(d: ReturnType<typeof decode>, errors: BackupError[]): BackupSnapshot {
  const duplicates = (scope: string, keys: string[]) => {
    const seen = new Set<string>();
    const reported = new Set<string>();
    for (const k of keys) {
      if (seen.has(k) && !reported.has(k)) {
        reported.add(k);
        errors.push({ code: "DUPLICATE_ID", detail: `${scope}[${k}]` });
      }
      seen.add(k);
    }
  };
  const lists = ["weights", "intake", "dishes", "drinkTypes", "activityTypes", "activities", "dayRecords", "settingsPeriods"] as const;
  for (const key of lists) duplicates(key, d[key].map((r) => r.id));
  duplicates("dayRecords.logicalDate", d.dayRecords.map((r) => r.logicalDate));
  duplicates("settingsPeriods.validFrom", d.settingsPeriods.map((r) => r.validFrom));

  const checker = (scope: string) => {
    const fail = (code: BackupErrorCode, field: string): never => { throw new DecodeError(code, `${scope}.${field}`); };
    return {
      instant: (text: string, field: string): Iso => checkedInstant(text) ?? fail("INVALID_VALUE", field),
      date: (text: string, field: string): LogicalDate => checkedDate(text) ?? fail("INVALID_VALUE", field),
      oneOf: <T extends string>(text: string, allowed: readonly T[], field: string): T =>
        allowed.find((a) => a === text) ?? fail("UNKNOWN_ENUM_VALUE", field),
      flagIf: (condition: boolean, code: BackupErrorCode, field: string) => {
        if (condition) errors.push({ code, detail: `${scope}.${field}` });
      },
    };
  };
  type Checker = ReturnType<typeof checker>;
  const conv = <D, T>(scope: string, dto: D, f: (dto: D, c: Checker) => T): T | null => {
    try {
      return f(dto, checker(scope));
    } catch (e) {
      if (!(e instanceof DecodeError)) throw e;
      errors.push({ code: e.code, detail: e.detail });
      return null;
    }
  };
  const all = <D extends { id: string }, T>(type: string, dtos: D[], f: (dto: D, c: Checker) => T): T[] =>
    dtos.map((dto) => conv(`${type}[${dto.id}]`, dto, f)).filter((r) => r !== null);

  return {
    profile: d.profile && conv(`profile[${d.profile.id}]`, d.profile, (p, c) => canonical.profile({
      ...p, updatedAt: c.instant(p.updatedAt, "updatedAt"), sex: c.oneOf(p.sex, ["MALE", "FEMALE"], "sex"), createdDate: c.date(p.createdDate, "createdDate"),
    })),
    weights: all("weights", d.weights, (w, c) => {
      c.flagIf(w.kg <= 0, "NON_POSITIVE_KG", "kg");
      return canonical.weight({
        ...w, updatedAt: c.instant(w.updatedAt, "updatedAt"), logicalDate: c.date(w.logicalDate, "logicalDate"), timestamp: c.instant(w.timestamp, "timestamp"),
      });
    }),
    intake: all("intake", d.intake, (e, c) => {
      c.flagIf(e.kcal < 0, "NEGATIVE_KCAL", "kcal");
      c.flagIf(e.liters !== null && e.liters < 0, "INVALID_VALUE", "liters");
      return canonical.intake({
        ...e, updatedAt: c.instant(e.updatedAt, "updatedAt"), logicalDate: c.date(e.logicalDate, "logicalDate"), timestamp: c.instant(e.timestamp, "timestamp"),
        source: c.oneOf(e.source, ["MANUAL", "DISH", "PHOTO_AI", "BARCODE", "DRINK"], "source"),
      });
    }),
    dishes: all("dishes", d.dishes, (x, c) => {
      c.flagIf(x.kcal < 0, "NEGATIVE_KCAL", "kcal");
      return canonical.dish({
        ...x, updatedAt: c.instant(x.updatedAt, "updatedAt"), lastUsedAt: x.lastUsedAt === null ? null : c.instant(x.lastUsedAt, "lastUsedAt"),
        origin: c.oneOf(x.origin, ["MANUAL", "PHOTO", "BARCODE"], "origin"),
      });
    }),
    drinkTypes: all("drinkTypes", d.drinkTypes, (x, c) => {
      c.flagIf(x.kcalPerLiter < 0, "NEGATIVE_KCAL", "kcalPerLiter");
      return canonical.drinkType({ ...x, updatedAt: c.instant(x.updatedAt, "updatedAt") });
    }),
    activityTypes: all("activityTypes", d.activityTypes, (t, c) => canonical.activityType({ ...t, updatedAt: c.instant(t.updatedAt, "updatedAt") })),
    activities: all("activities", d.activities, (a, c) => {
      c.flagIf(a.durationMin < 0, "INVALID_VALUE", "durationMin");
      c.flagIf(a.distanceKm !== null && a.distanceKm < 0, "INVALID_VALUE", "distanceKm");
      return canonical.activity({
        ...a, updatedAt: c.instant(a.updatedAt, "updatedAt"), logicalDate: c.date(a.logicalDate, "logicalDate"),
        source: c.oneOf(a.source, ["MANUAL", "HEALTH_CONNECT"], "source"),
      });
    }),
    dayRecords: all("dayRecords", d.dayRecords, (r, c) => canonical.dayRecord({
      ...r, updatedAt: c.instant(r.updatedAt, "updatedAt"), logicalDate: c.date(r.logicalDate, "logicalDate"),
      closedAt: r.closedAt === null ? null : c.instant(r.closedAt, "closedAt"),
    })),
    settings: conv("settings", d.settings, (s, c) => {
      c.flagIf(s.targetWeightKg !== null && s.targetWeightKg <= 0, "NON_POSITIVE_KG", "targetWeightKg");
      return canonical.settings({
        ...s, updatedAt: c.instant(s.updatedAt, "updatedAt"), startDate: s.startDate === null ? null : c.date(s.startDate, "startDate"),
      });
    }),
    settingsPeriods: all("settingsPeriods", d.settingsPeriods, (p, c) => canonical.period({
      ...p, updatedAt: c.instant(p.updatedAt, "updatedAt"), validFrom: c.date(p.validFrom, "validFrom"),
    })),
  };
}

// ---- Migration und Gesamtprüfung ----

/** Hebt eine Datei von `fromVersion` um genau eine Version an; `schemaVersion` setzt [migrate]. */
export interface BackupMigrator { fromVersion: number; migrate(root: Json): Json }

/** Hebt [root] auf die aktuelle Version, oder liefert null, wenn ein Glied der Kette fehlt. */
export function migrate(root: Json, from: number, migrators: readonly BackupMigrator[] = []): Json | null {
  let current = root;
  for (let version = from; version < CURRENT_SCHEMA_VERSION; version++) {
    const m = migrators.find((x) => x.fromVersion === version);
    if (!m) return null;
    current = { ...m.migrate(current), schemaVersion: version + 1 };
  }
  return current;
}

/** Bei Fehlern ist `snapshot` nur bestmöglich befüllt oder null; importierbar ist nur ohne `errors`. */
export interface Validated {
  schemaVersion: number;
  needsMigration: boolean;
  exportedAt: Iso | null;
  snapshot: BackupSnapshot | null;
  errors: BackupError[];
  warnings: BackupWarning[];
}

/** Prüft den Inhalt einer Sicherungsdatei; wirft bei ungültigen Dateien nicht. */
export function validateBackup(text: string, migrators: readonly BackupMigrator[] = []): Validated {
  const failed = (schemaVersion: number, needsMigration: boolean, code: BackupErrorCode, detail?: string): Validated => ({
    schemaVersion, needsMigration, exportedAt: null, snapshot: null, errors: [detail === undefined ? { code } : { code, detail }], warnings: [],
  });
  let root: unknown;
  try {
    root = JSON.parse(text);
  } catch {
    return failed(0, false, "NOT_JSON");
  }
  if (!isObject(root)) return failed(0, false, "NOT_JSON");
  const version = root.schemaVersion;
  if (!isInt(version)) return failed(0, false, "MISSING_SCHEMA_VERSION");
  if (version > CURRENT_SCHEMA_VERSION) return failed(version, false, "NEWER_VERSION");
  const needsMigration = version < CURRENT_SCHEMA_VERSION;

  let migrated: Json | null;
  try {
    migrated = migrate(root, version, migrators);
  } catch (e) {
    return failed(version, needsMigration, "MIGRATION_FAILED", String(e));
  }
  if (!migrated) return failed(version, needsMigration, "UNKNOWN_VERSION", String(version));

  let dto: ReturnType<typeof decode>;
  try {
    dto = decode(migrated);
  } catch (e) {
    if (!(e instanceof DecodeError)) throw e;
    return failed(version, needsMigration, e.code, e.detail);
  }
  const errors: BackupError[] = [];
  const exportedAt = checkedInstant(dto.exportedAt);
  if (exportedAt === null) errors.push({ code: "INVALID_VALUE", detail: "exportedAt" });
  const snapshot = convert(dto, errors);
  return { schemaVersion: version, needsMigration, exportedAt, snapshot, errors, warnings: fixOrphans(snapshot).warnings };
}
