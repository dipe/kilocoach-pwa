# Architektur

Wie der Code aufgebaut ist und welche Regeln gelten. Warum etwas so entschieden wurde, steht in [PROJECT.md](PROJECT.md).

## Überblick

Kilocoach ist eine Single-Page-App aus statischen Dateien. Es gibt keinen eigenen Server. Alle Daten liegen in der IndexedDB des Browsers.

```mermaid
flowchart TD
  subgraph Browser
    UI["src/ui und App.tsx<br>React-Bildschirme"]
    Data["src/data<br>Datenbank, Import/Export, Netz"]
    Domain["src/domain<br>Formeln und Regeln"]
    DB[("IndexedDB")]
    SW["Service Worker<br>App-Dateien und BLS-Tabelle"]
    UI --> Data
    UI --> Domain
    Data --> Domain
    Data --> DB
    UI -. liest live .-> DB
  end
  Data -->|Foto| KI["OpenRouter oder Google Gemini"]
  Data -->|Barcode-Nummer| OFF["Open Food Facts"]
```

| Schicht | Aufgabe | Darf importieren |
|---|---|---|
| `src/domain` | Formeln, Regeln, Prüfungen, Formate und Texte aus Werten. Keine Browser-Datenbank, kein Netz, kein DOM | nur `domain` |
| `src/data` | Laden und Speichern, Sicherung, CSV, Netzanfragen | `domain`, `data` |
| `src/ui`, `src/App.tsx` | Bildschirme, Navigation, Kamera, Fotoverkleinerung | alles |

## Regeln

- **Logischer Tag:** Ein Tag ist ein String `YYYY-MM-DD` (`LogicalDate`) und wechselt um 03:00 Wanduhrzeit. Der String-Vergleich entspricht der Datumsfolge. Einträge speichern ihren logischen Tag fest, ein Zeitzonenwechsel verschiebt also nichts. Umrechnung nur über `src/domain/time.ts`.
- **Heute** kommt in der Oberfläche aus `useToday()`. Der Wert wechselt um 03:00 und wird geprüft, sobald die App wieder sichtbar ist.
- **Zeitpunkte** sind ISO-Strings in UTC.
- **Abgeleitetes wird nicht gespeichert:** Grundumsatz, Verbrauch, Aktivitäts-kcal, Bilanz, Tagesstatus und Trend werden immer neu berechnet. Ein Nachtrag wirkt damit sofort überall.
- **Runden** wie Kotlin `roundToInt`, also `Math.round`, und nur einmal am Ende.
- **Jede Formel** hat Tests mit den Erwartungswerten aus den Originaltests.
- **Funktionen in `data`** nehmen als letzten Parameter ein optionales Objekt, meist mit `database` und `now`. So laufen Tests mit eigener Datenbank und fester Uhr. Zusammengehörige Änderungen laufen in einer Transaktion. Ungültige Werte lösen einen `RangeError` aus.
- **Texte der Oberfläche** sind deutsch.
- **Kommentare** wie `D-59` oder `[E1]` verweisen auf `docs/DECISIONS.md` und `docs/PROJECT.md` des Originals.

## Datenfluss

1. Ein Bildschirm liest mit `useLiveQuery` aus der Datenbank. Dexie führt die Abfrage bei jeder passenden Änderung neu aus.
2. Reine Funktionen aus `domain` machen daraus den Zustand für die Anzeige, z. B. `computeDaySummaries` → `dashboardState`.
3. Eine Eingabe prüft `domain`, eine Funktion aus `data` speichert sie. Danach zeichnet sich der Bildschirm von selbst neu.

Einen globalen Zustand gibt es nicht. Was über einen Bildschirm hinaus gilt, steht in der Datenbank oder in der Adresse.

**Kern der Rechnung** ist `computeDaySummaries` in `src/domain/balance.ts`. Die Funktion liefert je Tag Trendgewicht, Grundumsatz, Verbrauch, Zufuhr, Bilanz und Status. Startseite, Tagescheck, Wochenauswertung, Prognose, Zielmarke und CSV bauen darauf auf. `src/data/days.ts` lädt die Eingaben dafür.

## Navigation

Die Adresse steht im URL-Hash, z. B. `#/mahlzeiten?tag=2026-12-20&reiter=getraenke`. Das braucht keine Serverregeln und funktioniert mit der Zurück-Geste. Bausteine sind `useRoute`, `hrefTo`, `setRouteParam` und `useSelectedDay` in `src/ui/hooks.ts`.

| Route | Bildschirm |
|---|---|
| `#/` | Startseite |
| `#/tagescheck?tag=` | Tagescheck |
| `#/wochen` | Wochenauswertung |
| `#/mahlzeiten?tag=&reiter=` | Mahlzeiten; `reiter` ist `liste`, `getraenke` oder leer (Manuell) |
| `#/mahlzeiten/foto`, `#/mahlzeiten/barcode` | Foto schätzen, Barcode scannen |
| `#/mahlzeiten/zutaten` | Mahlzeit mit Zutaten; mit `eintrag=`, `kopie=` oder `gericht=` (Id oder `neu`), sonst eine neue Mahlzeit |
| `#/mahlzeiten/rezept` | Rezept einfügen |
| `#/mahlzeiten/getraenke` | Getränke verwalten |
| `#/aktivitaeten?tag=`, `#/aktivitaeten/typen` | Aktivitäten, Typen verwalten |
| `#/gewicht` | Gewicht |
| `#/mehr/anleitung?abschnitt=` | Bedienungsanleitung; `abschnitt` ist der Anker eines Kapitels oder Unterabschnitts, sonst das Inhaltsverzeichnis. Auch ohne Profil erreichbar |
| `#/mehr`, `#/mehr/profil`, `#/mehr/zielmarke`, `#/mehr/einstellungen` | Mehr und Unterseiten |

Ohne `tag` gilt heute. Unterseiten behalten Tag und Reiter. Ohne Profil zeigt `App.tsx` statt aller übrigen Routen das Onboarding.

## Datenmodell

Die Typen in `src/domain/model.ts` entsprechen dem JSON-Backup (Schema 1) des Originals. Alle Datensätze haben `id` (UUID) und `updatedAt`.

| Tabelle | Inhalt |
|---|---|
| `profile` | Größe, Geburtsjahr, Geschlecht (ein Datensatz) |
| `weights` | Messungen |
| `intake` | Mahlzeiten und Getränke, bei Bedarf mit Zutaten (`composition`) oder Mengenzähler (`drinkTaps`) |
| `dishes` | Gerichteliste |
| `drinkTypes`, `activityTypes` | Getränke- und Aktivitätstypen; Startwerte in `src/domain/seeds.ts` |
| `activities` | Aktivitäten und Schritte |
| `dayRecords` | Tagesabschlüsse aus der Android-App; nur für die Sicherung, der Status wird abgeleitet |
| `settingsPeriods` | Basisfaktor und Zieldefizit mit Gültigkeit ab einem Tag |
| `kv` | Einzelwerte, siehe unten |
| `safetyBackups` | Die neuesten 5 Sicherheits-Backups vor einem Import |

| Schlüssel in `kv` | Inhalt | In der Sicherung |
|---|---|---|
| `app` | `AppSettings`: Starttag, Zielgewicht, Portionen, Schritte-Sockel | ja |
| `lastExportAt` | Zeitpunkt der letzten Sicherung | nein |
| `openrouter_api_key`, `gemini_api_key` | API-Keys | **nein** |
| `ai_models` | Modellliste und aktives Modell | nein |

**API-Keys dürfen nie unter `app` liegen.** Nur dieser Eintrag wird gesichert.

Schemaänderungen bekommen in `src/data/db.ts` eine neue `version(n)`. Bestehende Versionen bleiben unverändert.

## Module

### `src/domain`

| Datei | Inhalt | Vorlage im Original |
|---|---|---|
| `time.ts` | Logischer Tag, Tageswechsel, ISO-Woche | `core-domain/time` |
| `energy.ts` | Grundumsatz, Verbrauch, Mindestzufuhr, Defizitgrenzen, Aktivitäts-kcal | `core-domain/energy` |
| `weight.ts`, `chart.ts` | Trend, Wochenveränderung; Zeiträume und Achsen des Diagramms | `core-domain/weight`, `feature-weight` |
| `balance.ts` | Tageswerte, Status, Wochen- und Gesamtbilanz | `core-domain/balance` |
| `forecast.ts` | Plan- und Ist-Prognose | `core-domain/forecast` |
| `dashboard.ts`, `weeks.ts`, `streak.ts`, `streakTexts.ts` | Regeln und Zustände für Startseite, Fächer, Wochenliste, Streak | `feature-dashboard` |
| `intake.ts`, `activity.ts`, `profile.ts`, `settings.ts` | Prüfungen und Grenzen für Eingaben | `core-domain`, `feature-*` |
| `food.ts`, `composition.ts` | BLS-Suche; Zutaten, Schlösser, Portionen | `core-domain/food`, `core-domain/meal` |
| `product.ts` | Antwort von Open Food Facts, Produktkarte | `integration-openfoodfacts`, `feature-intake` |
| `estimate.ts`, `aiModels.ts` | Prompt, Auswertung der KI-Antwort, Modellliste | `ai-estimation`, `core-domain/settings` |
| `recipe.ts` | Rezepttext lesen und ergänzen, beide Prompts, Auswahl der KI prüfen, Umrechnung auf eine Portion | – |
| `foodCandidates.ts` | Ähnlich benannte BLS-Einträge zu einer Rezeptzutat, ohne fertige Gerichte | – |
| `csv.ts` | Tabellen und ZIP | `core-data/backup` |
| `manual.ts` | Aufbau der Bedienungsanleitung, Suche nach Ankern | – |
| `format.ts` | Deutsche Zahlen- und Datumsformate | `core-ui/format` |
| `model.ts`, `seeds.ts` | Gespeicherte Typen, Startdaten | `core-domain` |

### `src/data`

| Datei | Inhalt |
|---|---|
| `db.ts`, `seed.ts` | Dexie-Schema, Einstellungen, dauerhafter Speicher, Startdaten |
| `days.ts`, `forecast.ts` | Tageswerte und Prognose laden |
| `intake.ts`, `drinks.ts`, `activity.ts`, `weight.ts`, `profile.ts`, `settings.ts` | Schreiben je Bereich |
| `backup.ts`, `backupFormat.ts`, `backupMerge.ts` | Export und Import; Format lesen und prüfen; Zusammenführen als reine Logik |
| `csvExport.ts` | CSV-Daten sammeln |
| `foodCatalog.ts` | BLS-Tabelle bei der ersten Suche laden |
| `products.ts` | Open Food Facts abfragen |
| `ai.ts` | Keys, Modellliste und KI-Anfragen |

### `src/ui`

- **Bildschirme:** `DashboardScreen`, `DayCheckScreen`, `WeeksScreen`, `MealsScreen`, `ActivitiesScreen`, `WeightScreen`, `ProfileScreen`, `TargetScreen`, `SettingsScreen` (mit `AiSection`), `ActivityTypesScreen`, `Onboarding`
- **Unterseiten und Teile der Mahlzeiten:** `DishList`, `DrinksTab`, `DrinkTypesScreen`, `MealPage`, `RecipePage`, `CopyText`, `FoodDialog`, `PhotoScreen`, `BarcodeScreen`
- **Grafik (SVG):** `Ring`, `WeekFan`, `WeightChart`, `StreakCard`, `icons`
- **Bausteine:** `Dialog`, `Snackbar`, `Stepper`, `TextField`, `NumberField`, `DayNavigator`, `MealForm`, `ProfileFormFields`, `BackupReminder`
- **Anleitung:** `Manual` (Seite, „?“ und Hilfefenster), `help.ts` (welcher Abschnitt zu welcher Seite gehört)
- **Browser-Zugriff:** `scanner.ts` (Kamera und `BarcodeDetector`), `photo.ts` (Foto verkleinern), `hooks.ts` (Adresse und Tageswechsel)

Stile stehen in `src/styles.css`.

**Barrierefreiheit**, bei neuen Seiten beachten:

- `usePageChange` setzt beim Seitenwechsel den Fenstertitel und den Fokus auf die `h1`. Jede Seite braucht deshalb genau eine.
- `Dialog` gibt den Fokus beim Schließen an den Auslöser zurück.
- Knöpfe nur mit Symbol bekommen ein `aria-label`, das auch den Eintrag nennt („Bier löschen“). Fehler tragen `role="alert"`.
- Text hat mindestens 4,5:1 Kontrast, Tippflächen sind möglichst 48 px groß (Ausnahme: die Punktkette im Streak).
- Zeilen müssen bei großer Schrift umbrechen: Breiten in `rem`, `flex-wrap`, und in Rastern `minmax(0, 1fr)`. Geprüft wird mit 200 % bei 360 px Breite.

### Bedienungsanleitung

Das Vite-Plugin `build/manual.ts` wandelt `docs/BEDIENUNGSANLEITUNG.md` in das Modul `virtual:manual` (Typ in `src/virtual-manual.d.ts`) um, das die App erst bei Bedarf lädt.

- Es versteht Überschriften bis `###`, Absätze, Listen, Tabellen, Zitate, **Fett**, `Code` und Links. Anderes Markdown bricht den Build ab.
- Wird eine Überschrift umbenannt, ändert sich ihr Anker. Ein Test meldet dann tote Verweise und „?“-Ziele in `src/ui/help.ts`.

## Sicherung und Import

- `backupFormat.ts` prüft eine Datei vollständig, bevor etwas geschrieben wird. Fehler verhindern den Import, Warnungen (z. B. Verweis auf ein fehlendes Gericht) nicht.
- **Zusammenführen** vergleicht nach `id`, der neuere `updatedAt` gewinnt. Gelöschtes wird nicht vermerkt und kann deshalb wiederkommen.
- **Ersetzen** leert die Tabellen und schreibt den Inhalt der Datei. API-Keys und Modellliste bleiben.
- Beides läuft in einer Transaktion, die zuerst ein Sicherheits-Backup anlegt. Schlägt etwas fehl, ändert sich nichts.

Neue gespeicherte Felder, die das Original nicht kennt, würden den Austausch mit der Android-App gefährden. Gerätespezifisches gehört deshalb in einen eigenen Eintrag in `kv`.

## Offline und Updates

- Der Service Worker (Workbox über `vite-plugin-pwa`) legt alle Dateien des Builds samt BLS-Tabelle in den Precache. Nach dem ersten Laden läuft die App ohne Netz.
- `registerType: "prompt"`: Eine neue Version wird im Hintergrund geladen und erst aktiv, wenn man „Neu laden“ tippt oder alle Fenster der App geschlossen waren.
- `base: "./"`: Alle Pfade sind relativ. Derselbe Build läuft auf einer eigenen Domain und in einem Unterordner.

## Externe Dienste

| Dienst | Wann | Was gesendet wird |
|---|---|---|
| Open Food Facts | Barcode gescannt oder Nummer gesucht | Nur die Nummer, ohne Cookies und Referrer |
| OpenRouter oder Google Gemini | „Kalorien schätzen“ | Verkleinertes Foto ohne Metadaten (längste Kante 1024 px), fester Prompt, API-Key im Kopf der Anfrage |

Wie bei jedem Abruf sehen die Dienste außerdem die IP-Adresse. Kein Dienst wird ohne eine Aktion des Nutzers angesprochen.

**Ablauf der Schätzung:** Foto verkleinern (`photo.ts`) → anfragen (`ai.ts`) → JSON auswerten und Zutaten mit dem BLS abgleichen (`estimate.ts`) → auf der Zutatenseite prüfen → speichern.

## Sicherheit

- Die CSP in `index.html` erlaubt Skripte nur aus der App selbst und Verbindungen nur zur App und zu den drei Diensten. **Ein neuer Dienst muss dort eingetragen werden.**
- API-Keys liegen unverschlüsselt in der IndexedDB. Jede Seite unter derselben Herkunft (Origin) könnte sie lesen, daher die Empfehlung einer eigenen Subdomain.
- Die Oberfläche erfährt nur, ob ein Key da ist, nie den Key selbst.
- Texte aus fremden Quellen (Open Food Facts, KI, Import) gelten als nicht vertrauenswürdig. React gibt sie nur als Text aus, der CSV-Export entschärft Formeln.

## Tests

`npm test` führt alle Tests mit Vitest aus:

- `src/domain/*.test.ts`: reine Logik mit den Werten aus den Originaltests.
- `src/data/*.test.ts`: Datenbankfunktionen mit `fake-indexeddb`, Netzanfragen mit nachgestelltem `fetch`.
- `src/App.test.tsx`: Abläufe in der Oberfläche mit Testing Library und jsdom.

Die CSV-Tests entpacken das ZIP mit dem Programm `unzip`. `npm run typecheck` prüft die Typen streng, `npm run build` ebenso vor dem Bauen. Kamera, Service Worker und Darstellung decken die Tests nicht ab. Sie prüft man im Browser, am besten mit `npm run preview` und auf dem Handy.

## Veröffentlichung

`.github/workflows/pages.yml` testet jeden Push und jeden Pull Request. Von `main` geht der Build nach bestandenen Tests auf GitHub Pages. Einrichtung und andere Webserver: [README](../README.md#selbst-aufsetzen).
