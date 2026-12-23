// Logischer Tag [T1] und ISO-Woche [T6], portiert aus core-domain/time (LogicalDay, LogicalWeek).
// Ein LogicalDate ist ein String "YYYY-MM-DD"; Stringvergleich entspricht der Datumsreihenfolge.
// Zeitpunkte sind Millisekunden seit Epoche (UTC), Zeitzonen IANA-Namen wie "Europe/Berlin".

export type LogicalDate = string & { readonly __brand: "LogicalDate" };

/** Stunde des Tageswechsels (03:00 Wanduhrzeit), [T1]. */
export const DAY_START_HOUR = 3;

const DAY_MS = 86_400_000;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseDate(s: string): LogicalDate {
  const m = DATE_RE.exec(s);
  if (!m) throw new Error(`Ungültiges Datum: ${s}`);
  const ms = Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!);
  if (toDateString(ms) !== s) throw new Error(`Ungültiges Datum: ${s}`);
  return s as LogicalDate;
}

function toDateString(utcMs: number): LogicalDate {
  return new Date(utcMs).toISOString().slice(0, 10) as LogicalDate;
}

function utcMsOf(d: LogicalDate): number {
  return Date.parse(`${d}T00:00:00Z`);
}

export const plusDays = (d: LogicalDate, n: number): LogicalDate => toDateString(utcMsOf(d) + n * DAY_MS);
export const minusDays = (d: LogicalDate, n: number): LogicalDate => plusDays(d, -n);
/** Kalendermonate zurück; fehlt der Tag im Zielmonat, gilt dessen letzter Tag (wie java.time). */
export function minusMonths(d: LogicalDate, n: number): LogicalDate {
  const [y, m, day] = d.split("-").map(Number) as [number, number, number];
  const lastDay = new Date(Date.UTC(y, m - n, 0)).getUTCDate();
  return toDateString(Date.UTC(y, m - 1 - n, Math.min(day, lastDay)));
}
/** Kalendertage von [from] bis [to] (negativ, wenn [to] davor liegt). */
export const daysBetween = (from: LogicalDate, to: LogicalDate): number => Math.round((utcMsOf(to) - utcMsOf(from)) / DAY_MS);
export const yearOf = (d: LogicalDate): number => +d.slice(0, 4);
/** ISO-Wochentag: 1 = Montag … 7 = Sonntag. */
export const isoDayOfWeek = (d: LogicalDate): number => ((new Date(utcMsOf(d)).getUTCDay() + 6) % 7) + 1;
export const maxDate = (a: LogicalDate, b: LogicalDate): LogicalDate => (a > b ? a : b);

// ---- Zeitzonen ----

const formatters = new Map<string, Intl.DateTimeFormat>();
function formatter(zone: string): Intl.DateTimeFormat {
  let f = formatters.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-CA", {
      timeZone: zone, hourCycle: "h23",
      year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
    });
    formatters.set(zone, f);
  }
  return f;
}

interface WallTime { y: number; mo: number; d: number; h: number; mi: number; s: number }

function wallTime(instantMs: number, zone: string): WallTime {
  const p: Record<string, number> = {};
  for (const part of formatter(zone).formatToParts(new Date(instantMs))) {
    if (part.type !== "literal") p[part.type] = +part.value;
  }
  return { y: p.year!, mo: p.month!, d: p.day!, h: p.hour!, mi: p.minute!, s: p.second! };
}

/** UTC-Offset von [zone] zum Zeitpunkt [instantMs] in ms (ganze Sekunden). */
function offsetMs(instantMs: number, zone: string): number {
  const w = wallTime(instantMs, zone);
  const asUtc = Date.UTC(w.y, w.mo - 1, w.d, w.h, w.mi, w.s);
  return asUtc - Math.floor(instantMs / 1000) * 1000;
}

/** Zeitpunkt einer Wanduhrzeit in [zone]; bei Doppeldeutigkeit der frühere, in einer Lücke danach (wie java.time). */
export function zonedInstant(date: LogicalDate, hour: number, minute: number, zone: string): number {
  const guess = utcMsOf(date) + (hour * 60 + minute) * 60_000;
  const o1 = offsetMs(guess, zone);
  const t1 = guess - o1;
  const o2 = offsetMs(t1, zone);
  if (o1 === o2) {
    // Überlappung: gibt es mit dem größeren Offset eine frühere Lösung?
    const earlierOffset = offsetMs(t1 - 3_600_000, zone);
    if (earlierOffset > o1 && offsetMs(guess - earlierOffset, zone) === earlierOffset) return guess - earlierOffset;
    return t1;
  }
  // Lücke: java.time verschiebt um die Länge der Lücke nach vorn.
  return guess - Math.min(o1, o2);
}

/** Gerätezeitzone. */
export const deviceZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** Logischer Tag eines Zeitpunkts: vor 03:00 Wanduhrzeit gilt der Vortag, [T1]. */
export function logicalDayOf(instantMs: number, zone: string): LogicalDate {
  const w = wallTime(instantMs, zone);
  const date = parseDate(`${w.y.toString().padStart(4, "0")}-${pad(w.mo)}-${pad(w.d)}`);
  return w.h < DAY_START_HOUR ? minusDays(date, 1) : date;
}

/** Beginn des logischen Tages: 03:00 Wanduhrzeit. */
export const startOfLogicalDay = (d: LogicalDate, zone: string): number => zonedInstant(d, DAY_START_HOUR, 0, zone);

/** Erster Zeitpunkt strikt nach [instantMs], an dem in [zone] ein neuer logischer Tag beginnt. */
export function nextBoundary(instantMs: number, zone: string): number {
  let d = logicalDayOf(instantMs, zone);
  for (;;) {
    d = plusDays(d, 1);
    const c = startOfLogicalDay(d, zone);
    if (c > instantMs) return c;
  }
}

const pad = (n: number) => n.toString().padStart(2, "0");

// ---- ISO-Woche ----

export interface WeekId { year: number; week: number }

export const weekKey = (w: WeekId): string => `${w.year.toString().padStart(4, "0")}-W${pad(w.week)}`;

export function weekOf(d: LogicalDate): WeekId {
  const thursday = plusDays(d, 4 - isoDayOfWeek(d));
  const year = yearOf(thursday);
  const jan1 = parseDate(`${year.toString().padStart(4, "0")}-01-01`);
  return { year, week: Math.floor(daysBetween(jan1, thursday) / 7) + 1 };
}

export function mondayOf(w: WeekId): LogicalDate {
  const jan4 = parseDate(`${w.year.toString().padStart(4, "0")}-01-04`);
  return plusDays(jan4, 1 - isoDayOfWeek(jan4) + (w.week - 1) * 7);
}

export const sameWeek = (a: WeekId, b: WeekId) => a.year === b.year && a.week === b.week;

/** Tage der Woche ab [startDate] (Teilwoche), [T6]. */
export function daysInWeek(w: WeekId, startDate: LogicalDate): LogicalDate[] {
  const monday = mondayOf(w);
  return [0, 1, 2, 3, 4, 5, 6].map((i) => plusDays(monday, i)).filter((d) => d >= startDate);
}

/** Laufende Wochennummer seit dem Start, Startwoche = 1 (D-111). */
export function weekNumberSinceStart(startDate: LogicalDate, date: LogicalDate): number {
  const weeks = Math.floor(daysBetween(mondayOf(weekOf(startDate)), mondayOf(weekOf(date))) / 7);
  return Math.max(1, weeks + 1);
}
