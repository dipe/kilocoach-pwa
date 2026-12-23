import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useRef, useState } from "react";
import { loadSettings } from "../data/db";
import { type LogicalDate, deviceZone, logicalDayOf, nextBoundary, parseDate } from "../domain/time";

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

/** Bildschirm und Parameter aus dem URL-Hash: `#/mahlzeiten?tag=2026-12-20&reiter=liste`. So funktioniert die Zurück-Geste von Android. */
export interface Route { path: string; params: URLSearchParams }

function parseRoute(hash: string): Route {
  const [path = "", query] = hash.replace(/^#\/?/, "").split("?");
  return { path, params: new URLSearchParams(query) };
}

/** Adresse eines Bildschirms; leere Parameter entfallen. */
export function hrefTo(path: string, params: Record<string, string | null | undefined> | URLSearchParams = {}): string {
  const entries = params instanceof URLSearchParams ? [...params] : Object.entries(params).filter((e): e is [string, string] => !!e[1]);
  return `#/${path}${entries.length > 0 ? `?${new URLSearchParams(entries)}` : ""}`;
}

/** Nur Tag und Reiter: damit führen Unterseiten von „Mahlzeiten“ dorthin zurück, wo sie geöffnet wurden. */
export const tabParams = (params: URLSearchParams) => ({ tag: params.get("tag"), reiter: params.get("reiter") });

/** Ändert einen Parameter des offenen Bildschirms, ohne einen Schritt für die Zurück-Geste anzulegen. */
export function setRouteParam(name: string, value: string | null) {
  const { path, params } = parseRoute(location.hash);
  if (value) params.set(name, value);
  else params.delete(name);
  history.replaceState(history.state, "", hrefTo(path, params));
  window.dispatchEvent(new HashChangeEvent("hashchange"));
}

/** Wechselt den Bildschirm, ohne einen Schritt für die Zurück-Geste anzulegen. */
export function replaceRoute(path: string, params: Parameters<typeof hrefTo>[1] = {}) {
  history.replaceState(null, "", hrefTo(path, params));
  window.dispatchEvent(new HashChangeEvent("hashchange"));
}

/**
 * Meldet einen Seitenwechsel wie bei echten Seiten: Titel des Fensters, Fokus auf die Überschrift (Screenreader lesen sie vor) und
 * neue Seiten von oben. Beim Zurückgehen bleibt die Bildlaufposition, die der Browser wiederherstellt.
 */
export function usePageChange(path: string, title: string) {
  const main = useRef<HTMLElement>(null);
  const previous = useRef(path);
  useEffect(() => {
    document.title = `${title} – Kilocoach`;
    const known = history.state?.seen === true;
    if (!known) history.replaceState({ seen: true }, "");
    if (previous.current === path) return;
    previous.current = path;
    if (!known) window.scrollTo(0, 0);
    // Die Startseite hat ihre Überschrift erst, wenn die Daten geladen sind.
    const target = main.current?.querySelector("h1") ?? main.current;
    if (target) {
      target.tabIndex = -1;
      target.focus({ preventScroll: true });
    }
  }, [path, title]);
  return main;
}

/** Wie [usePageChange] für Seiten, die sich innerhalb eines Pfads ändern und ihren Inhalt erst laden: neue Abschnitte beginnen bei `target`. */
export function enterSection(title: string, target: HTMLElement | null) {
  document.title = `${title} – Kilocoach`;
  const known = history.state?.section === true;
  if (!known) history.replaceState({ ...history.state, seen: true, section: true }, "");
  if (!target) return;
  target.tabIndex = -1;
  target.focus({ preventScroll: true });
  if (known) return;
  if (target.tagName === "H1") window.scrollTo(0, 0);
  else target.scrollIntoView();
}

export function useRoute(): Route {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const update = () => setHash(location.hash);
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  return parseRoute(hash);
}

function dateOrNull(text: string | null): LogicalDate | null {
  try {
    return text ? parseDate(text) : null;
  } catch {
    return null;
  }
}

export interface SelectedDay { date: LogicalDate; min: LogicalDate | null; today: LogicalDate; onChange: (date: LogicalDate) => void }

/** Gewählter Tag aus der Adresse, begrenzt auf Starttag bis heute; null, solange der Starttag lädt. */
export function useSelectedDay(): SelectedDay | null {
  const today = useToday();
  // Ohne oder mit unlesbarem Tag gilt heute; so wandert die Ansicht mit dem Tageswechsel mit.
  const selected = dateOrNull(useRoute().params.get("tag"));
  const startDate = useLiveQuery(async () => (await loadSettings())?.startDate ?? null);
  if (startDate === undefined) return null;
  const min = startDate && startDate <= today ? startDate : null;
  let date = selected && selected < today ? selected : today;
  if (min && date < min) date = min;
  return { date, min, today, onChange: (d) => setRouteParam("tag", d === today ? null : d) };
}
