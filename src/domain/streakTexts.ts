// Textvarianten der Streak-Karte, unverändert aus dem Original übernommen (dashboard_streak_*); {} steht für die Zahl.

import type { StreakSituation } from "./streak";

export const STREAK_TEXTS: Record<StreakSituation, readonly string[]> = {
  running: [
    "Stark: Du hast {} in Folge eingetragen.",
    "Läuft: {} am Stück eingetragen. Weiter so!",
    "Dranbleiben zahlt sich aus: {} in Folge.",
    "Schön konstant: {} hintereinander eingetragen.",
    "{} in Folge – das ist Routine.",
  ],
  running_one: [
    "Gestern eingetragen – das ist der Anfang einer Serie.",
    "Eine Serie beginnt: Gestern ist drin. Weiter so!",
    "Guter Start: Gestern ist eingetragen.",
    "Der erste Tag der Serie steht. Bleib dran!",
  ],
  waiting: [
    "Gestern fehlt noch – trag nach, dann läuft deine Serie mit {} weiter.",
    "Kleine Lücke bei gestern: Trag nach, damit deine Serie von {} nicht abreißt.",
    "Deine Serie von {} wartet auf gestern. Ein Nachtrag, und sie läuft weiter.",
    "Gestern ist noch offen. Trag es nach, dann bleibt deine Serie von {} erhalten.",
  ],
  fresh: [
    "Eine neue Serie startet: Bleib dran!",
    "Frischer Start: Mit dem nächsten Eintrag beginnt eine neue Serie.",
    "Los geht's: Einmal eintragen bitte!",
    "Eine neue Serie wartet auf ihren ersten Tag.",
  ],
  goal: [
    "Gestern: Tagesziel erreicht. Weiter so!",
    "Gestern hat es gepasst: Tagesziel erreicht!",
    "Tagesziel von gestern erreicht. Schön!",
    "Gestern genau im Zielbereich – stark.",
  ],
  slight_deficit: [
    "Gestern leicht im Minus – bleib stark!",
    "Gestern ein kleines Minus ({}). Das passt.",
    "Gestern Verbrauch unterboten: ruhig und stetig.",
    "Gestern leicht im Minus. Du packst das!",
  ],
  balanced: [
    "Gestern exakt ausgeglichen: ±0 kcal.",
    "Gestern Punktlandung ±0: Zumindest wirst du so nicht fetter! *Zwinkersmiley*.",
    "Gestern genau auf Verbrauch gegessen (±0 kcal). Bleib dran!",
  ],
  small_surplus: [
    "Gestern knapp drüber ({}) – kein Ding, heute geht es weiter.",
    "Ein kleines Plus von gestern ({}). Das gleicht sich wieder aus.",
    "Gestern ein bisschen mehr gefuttert als verbraucht ({}). Halb so wild.",
    "Gestern leicht im Plus ({}). Heute einfach weitermachen.",
  ],
  surplus: [
    "Okay, du hattest einen Cheatday: {}. Heute Kurs halten!",
    "Gestern ging es über den Verbrauch: {}. Heute ist ein neuer Tag.",
    "Gestern etwas mehr gegessen als verbraucht ({}). Kein Drama, aber bleib auf Kurs.",
    "Ein Tag im Plus ({}) gehört dazu. Heut wieder Stärke zeigen.",
    "Oh ({}) drüber: Du machst einen Cheatday, ohne mich einzuladen?",
  ],
  very_large_deficit: [
    "Gestern war das Defizit sehr groß ({}). Gönn dir heute ruhig etwas mehr.",
    "Gestern lag die Bilanz bei {}. Ungesund! Iss heute ausreichend.",
    "Satte ({})? Iss ruhig mehr, diese App funktioniert nicht für Radikaldiäten.",
    "Übles Defizit ({}). Bist du im Hungerstreik? Iss mal was!",
    "Sehr großes Defizit gestern ({}). Pass auf dich auf.",
  ],
  invalid: [
    "Gestern lag die Zufuhr unter der Mindestzufuhr, der Tag zählt nicht. Iss heute bitte ausreichend.",
    "Sorry, wenn du zu wenig isst, kann ich dich nicht erfassen. Heute gönn dir genug.",
    "Gestern war die Zufuhr sehr niedrig. Fehlt vielleicht noch ein Eintrag? Sonst: Heute ausreichend essen.",
    "Das war gestern zu wenig. Achte darauf, ausreichend zu essen.",
  ],
};
