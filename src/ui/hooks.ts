import { useEffect, useState } from "react";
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
