import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useState } from "react";
import { loadSettings } from "../data/db";
import { type LogicalDate, deviceZone, logicalDayOf, nextBoundary } from "../domain/time";

const currentDay = () => logicalDayOf(Date.now(), deviceZone());

/** Heutiger logischer Tag; wechselt um 03:00 und wird geprüft, sobald die App wieder sichtbar ist. */
export function useToday(): LogicalDate {
  const [today, setToday] = useState(currentDay);
  useEffect(() => {
    const refresh = () => setToday(currentDay());
    const timer = setTimeout(refresh, nextBoundary(Date.now(), deviceZone()) - Date.now() + 500);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [today]);
  return today;
}

export interface SelectedDay { date: LogicalDate; min: LogicalDate | null; today: LogicalDate; onChange: (date: LogicalDate) => void }

/** Gewählter Tag für Mahlzeiten und Aktivitäten, begrenzt auf Starttag bis heute; null, solange der Starttag lädt. */
export function useSelectedDay(): SelectedDay | null {
  const today = useToday();
  // null = heute, wandert mit dem Tageswechsel mit.
  const [selected, setSelected] = useState<LogicalDate | null>(null);
  const startDate = useLiveQuery(async () => (await loadSettings())?.startDate ?? null);
  if (startDate === undefined) return null;
  const min = startDate && startDate <= today ? startDate : null;
  let date = selected && selected < today ? selected : today;
  if (min && date < min) date = min;
  return { date, min, today, onChange: (d) => setSelected(d === today ? null : d) };
}

/** Aktueller Pfad aus dem URL-Hash (`#/mehr/profil` → `mehr/profil`); so funktioniert die Zurück-Geste von Android. */
export function useRoute(): string {
  const read = () => location.hash.replace(/^#\/?/, "");
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const update = () => setRoute(read());
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  return route;
}
