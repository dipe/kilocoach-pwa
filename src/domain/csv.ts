// CSV-Export (D-27, D-79, D-80): vier Tabellen für das deutsche Excel, als ZIP verpackt. Portiert aus core-data/backup (CsvFormat, CsvExporter).

import { type DaySummary, type DayStatus, entryNetKcal } from "./balance";
import { formatDate, formatOneDecimal } from "./format";
import type { ActivityEntry, ActivityType, IntakeEntry, IntakeSource, WeightMeasurement } from "./model";

export interface CsvFile { name: string; text: string }
export interface CsvInputs {
  days: readonly DaySummary[];
  intake: readonly IntakeEntry[];
  activities: readonly ActivityEntry[];
  activityTypes: readonly ActivityType[];
  weights: readonly WeightMeasurement[];
}

const STATUS: Record<DayStatus, string> = { OPEN: "OFFEN", CLOSED: "ABGESCHLOSSEN", INVALID: "UNGÜLTIG" };
const SOURCE: Record<IntakeSource, string> = { MANUAL: "Manuell", DISH: "Gericht", PHOTO_AI: "Foto-KI", BARCODE: "Barcode", DRINK: "Getränk" };

/** In Anführungszeichen, wenn nötig; enthaltene Anführungszeichen werden verdoppelt. */
const field = (text: string): string => (/[;"\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text);
/** Namen kommen auch aus fremden Quellen (Open Food Facts, KI): Tabellenprogramme dürfen sie nicht als Formel ausführen. */
const nameField = (name: string): string => (/^\s*[=+\-@]/.test(name) ? `'${name}` : name);
const line = (fields: readonly (string | number)[]): string => `${fields.map((f) => field(String(f))).join(";")}\r\n`;
/** Das vorangestellte BOM lässt Excel die Umlaute richtig lesen. */
const file = (name: string, header: string[], rows: (string | number)[][]): CsvFile => ({ name, text: `\uFEFF${[header, ...rows].map(line).join("")}` });

const sortedBy = <T>(items: readonly T[], ...keys: ((t: T) => string)[]): T[] => [...items].sort((a, b) => {
  const key = keys.find((k) => k(a) !== k(b));
  return key ? (key(a) < key(b) ? -1 : 1) : 0;
});

export function csvFiles({ days, intake, activities, activityTypes, weights }: CsvInputs, zone: string): CsvFile[] {
  const clock = new Intl.DateTimeFormat("de-DE", { timeZone: zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const time = (iso: string) => clock.format(Date.parse(iso));
  const types = new Map(activityTypes.map((t) => [t.id, t]));
  const bmrByDate = new Map(days.map((d) => [d.date, d.bmr]));
  return [
    file("tage.csv", ["Datum", "Status", "Zufuhr_kcal", "Aktivität_kcal", "TDEE_kcal", "Bilanz_kcal", "Trendgewicht_kg"],
      sortedBy(days, (d) => d.date).map((d) => [
        formatDate(d.date), STATUS[d.status], d.intakeKcal, Math.round(d.activityKcal), d.tdee, d.balance, formatOneDecimal(d.trendKg),
      ])),
    file("mahlzeiten.csv", ["Datum", "Uhrzeit", "Name", "kcal", "Quelle"],
      sortedBy(intake, (e) => e.timestamp, (e) => e.id).map((e) => [formatDate(e.logicalDate), time(e.timestamp), nameField(e.name), e.kcal, SOURCE[e.source]])),
    file("aktivitaeten.csv", ["Datum", "Aktivität", "Dauer_min", "kcal"],
      sortedBy(activities.filter((a) => !a.excluded), (a) => a.logicalDate, (a) => a.updatedAt, (a) => a.id).map((a) => {
        const type = types.get(a.typeId);
        // Tage vor dem Starttag haben keinen Grundumsatz und ergeben 0 kcal.
        return [formatDate(a.logicalDate), nameField(type?.name ?? "Unbekannt"), a.durationMin, Math.round(entryNetKcal(type, a.durationMin, bmrByDate.get(a.logicalDate) ?? 0))];
      })),
    file("gewichte.csv", ["Datum", "Uhrzeit", "Gewicht_kg"],
      sortedBy(weights, (w) => w.timestamp, (w) => w.id).map((w) => [formatDate(w.logicalDate), time(w.timestamp), formatOneDecimal(w.kg)])),
  ];
}

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  return c;
});
const crc32 = (bytes: Uint8Array): number => (bytes.reduce((c, b) => CRC_TABLE[(c ^ b) & 0xff]! ^ (c >>> 8), 0xffffffff) ^ 0xffffffff) >>> 0;

/** Packt die Dateien unkomprimiert in ein ZIP; `modified` ist Datum und Uhrzeit des Geräts. */
export function zipFiles(files: readonly CsvFile[], modified: Date): Uint8Array<ArrayBuffer> {
  const u16 = (n: number) => [n & 0xff, (n >>> 8) & 0xff];
  const u32 = (n: number) => [...u16(n), ...u16(n >>> 16)];
  const dosTime = (modified.getHours() << 11) | (modified.getMinutes() << 5) | (modified.getSeconds() >> 1);
  const dosDate = ((modified.getFullYear() - 1980) << 9) | ((modified.getMonth() + 1) << 5) | modified.getDate();
  const encoder = new TextEncoder();
  const parts: Uint8Array[] = [];
  const directory: Uint8Array[] = [];
  let offset = 0;
  for (const f of files) {
    const name = encoder.encode(f.name);
    const data = encoder.encode(f.text);
    // Version 2.0, Namen in UTF-8, ohne Kompression.
    const common = [...u16(20), ...u16(0x0800), ...u16(0), ...u16(dosTime), ...u16(dosDate), ...u32(crc32(data)), ...u32(data.length), ...u32(data.length), ...u16(name.length), ...u16(0)];
    const local = Uint8Array.from([...u32(0x04034b50), ...common, ...name]);
    directory.push(Uint8Array.from([...u32(0x02014b50), ...u16(20), ...common, ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset), ...name]));
    parts.push(local, data);
    offset += local.length + data.length;
  }
  const directorySize = directory.reduce((sum, d) => sum + d.length, 0);
  const end = Uint8Array.from([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(directorySize), ...u32(offset), ...u16(0)]);
  const zip = new Uint8Array(offset + directorySize + end.length);
  let at = 0;
  for (const part of [...parts, ...directory, end]) {
    zip.set(part, at);
    at += part.length;
  }
  return zip;
}
