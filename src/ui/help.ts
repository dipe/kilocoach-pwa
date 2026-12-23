// Welcher Abschnitt der Anleitung zu welcher Seite gehört (Anker wie in docs/BEDIENUNGSANLEITUNG.md). Ein Test prüft, dass es alle gibt.

export const MANUAL_PATH = "mehr/anleitung";

/** Schlüssel: Pfad der Seite, bei den Reitern der Mahlzeiten mit `?reiter`. */
export const PAGE_HELP: Record<string, string> = {
  "": "5-die-startseite",
  tagescheck: "10-der-tagescheck",
  wochen: "56-wochenauswertung-wochen",
  mahlzeiten: "61-reiter-manuell",
  "mahlzeiten?liste": "62-reiter-liste-deine-gerichte",
  "mahlzeiten?getraenke": "71-menge-eintragen",
  "mahlzeiten/zutaten": "63-mit-zutaten",
  "mahlzeiten/foto": "64-foto-schätzen",
  "mahlzeiten/barcode": "65-barcode-scannen",
  "mahlzeiten/rezept": "67-rezept-einfügen",
  "mahlzeiten/getraenke": "72-getränke-verwalten",
  aktivitaeten: "8-aktivitäten",
  "aktivitaeten/typen": "83-typen-und-met-wert",
  gewicht: "9-gewicht",
  "mehr/profil": "3-erster-start-und-profil-anlegen",
  "mehr/zielmarke": "111-zielmarke-zieldefizit-und-zielgewicht",
  "mehr/einstellungen": "11-zielmarke-und-einstellungen",
};
export const AI_HELP = "115-ki-für-die-foto-schätzung";
export const DATA_HELP = "12-daten-sichern-und-umziehen";

export const pageHelp = (path: string, tab: string | null): string | undefined => PAGE_HELP[`${path}?${tab}`] ?? PAGE_HELP[path];
