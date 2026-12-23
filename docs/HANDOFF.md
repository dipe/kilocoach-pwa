# Übergabe aus der Planungs-Session (Stand 2026-12-22)

## Ziel
Die Android-App Kilocoach (https://github.com/dgi-ct/kilocoach, c't, MIT) als PWA nachbauen.
Zielplattform vorerst nur **Chrome auf Android**. Kein Konto, kein eigener Server, Daten nur im Browser.

## Entscheidungen
- Stack: TypeScript, React 19, Vite 8, vite-plugin-pwa, Dexie (IndexedDB), Vitest. Hosting statisch (z. B. GitHub Pages).
- Formeln, Rundung (wie Kotlin `roundToInt` = `Math.round`), Tageswechsel 03:00 und Datenmodell 1:1 aus dem Original.
- JSON-Backup soll das Original-Format (Schema 1, `core-data/.../backup/dto/BackupDto.kt`) lesen und schreiben.
- Start-Getränke/-Aktivitäten mit den festen UUIDs des Originals (`src/domain/seeds.ts`).
- Barcode: nativer `BarcodeDetector` (Chrome Android), kein ZXing. Danach Open Food Facts.
- Foto-KI: OpenRouter bzw. Gemini direkt aus dem Browser mit eigenem API-Key; Bild vorher auf 1024 px verkleinern.
  Gemini Nano entfällt. Key liegt im Browser-Speicher; strenge CSP in `index.html`, keine Fremdskripte.
- Kein Health Connect im Web: „Schritte eintragen“ legt je Tag einen Eintrag „Gehen“ mit `steps` und Quelle `MANUAL` an (Minuten über dem Sockel wie im Original).
  So behandelt ihn die Android-App nach einem Import als eigenen Eintrag und zählt ihre Schritte nicht zusätzlich. Importierte Health-Connect-Einträge bleiben nur schaltbar.
  Abend-Erinnerung (22 Uhr) ist ohne Server nicht zuverlässig möglich; offen.
- Sicherheits-Backups vor einem Import liegen in IndexedDB (Tabelle `safetyBackups`, die neuesten 5), im selben Speicher wie die Daten:
  Sie helfen gegen einen falschen Import, nicht gegen gelöschte Browserdaten.
- Backup-Erinnerung auf „Start“ nach 14 Tagen ohne Export und Download der Sicherheits-Backups: Ergänzungen gegenüber dem Original.
- Hosting: GitHub Pages, erreichbar unter `dipe.de/kilocoach-pwa/`, weil die Benutzerseite des Kontos diese Domain nutzt. Die App teilt sich
  damit den Browser-Speicher (Origin) mit der Homepage; vor dem Speichern eines API-Keys (Phase 6) noch einmal abwägen.
- API-Key in `kv` nie unter dem Schlüssel `app` ablegen; nur dieser Eintrag wird gesichert.
- Größtes Risiko Datenverlust: `navigator.storage.persist()` (eingebaut) und Backup-Erinnerung gehören ins MVP.
- Bei Widersprüchen gilt der Code des Originals, nicht `docs/PROJECT.md` (stellenweise überholt, z. B. Radfahren, Health Connect).

## Phasen
1. Machbarkeit auf dem Handy (Checkliste in README.md) — App läuft laut Nutzertest auf dem Handy; Kamera und `BarcodeDetector` bestätigt, CORS der beiden KI-Dienste geprüft (erlaubt)
2. Rechenkern `src/domain` — **fertig**, 25 Tests mit Erwartungswerten aus den Originaltests
3. Daten `src/data` — **fertig**: Dexie-Schema, Seeds, persist, JSON-Backup (`backup.ts` Service, `backupFormat.ts` Lesen/Prüfen/Schreiben,
   `backupMerge.ts` Zusammenführen) mit portierten Originaltests. Mit einer echten Android-Sicherung noch ungetestet
4. MVP-Bildschirme — **fertig** (`src/ui`): Startseite, Tagescheck, Onboarding/Profil, Zielmarke, Einstellungen mit Backup, Gewicht, Mahlzeiten, Aktivitäten
   - Navigation über URL-Hash mit Parametern: `#/mahlzeiten?tag=2026-12-20&reiter=getraenke` (`hrefTo`, `setRouteParam`, `useRoute` in `src/ui/hooks.ts`). Ohne `tag` gilt heute;
     Tag und Reiter überstehen Neuladen und Unterseiten, ein Tipp auf den Tab führt zurück zu heute
   - Startseite und Tagescheck: `src/domain/dashboard.ts` (Regeln, Ringanteile), `src/data/days.ts` (`loadDaySummaries`), `src/ui/DashboardScreen.tsx`, `src/ui/DayCheckScreen.tsx`, `src/ui/Ring.tsx`.
   - Mahlzeiten: `src/domain/intake.ts` (Regeln), `src/data/intake.ts` (Einträge, Gerichte), `src/data/drinks.ts`, `src/ui/MealsScreen.tsx`.
   - Aktivitäten: `src/domain/activity.ts`, `src/data/activity.ts`, `src/ui/ActivitiesScreen.tsx`, `src/ui/ActivityTypesScreen.tsx`
   - Zielmarke (Zieldefizit, Zielgewicht) und Einstellungen (Basisfaktor, Schritte-Sockel): `src/data/settings.ts`, `src/domain/settings.ts` (`deficitLimit`), `src/ui/TargetScreen.tsx`,
     `src/ui/SettingsScreen.tsx`. Änderungen gelten ab heute; der Sockel rechnet von Hand eingetragene Schritte von heute um (unter dem Sockel 0 Minuten, der Eintrag bleibt).
     Aus dem Original fehlt die Abend-Erinnerung (Phase 7)
5. Auswertung — **fertig** (Tagesringe, Wochenfächer, Streak, Wochenliste, Gewichtsdiagramm, Prognose)
   - Gewicht-Tab: `src/domain/chart.ts` (Zeiträume, Achsen, Datenreihen), `src/domain/forecast.ts` (Rechnung und Texte), `src/data/forecast.ts`, `src/ui/WeightChart.tsx` (SVG).
     Bewusste Abweichungen vom Original: Prognosen über 100 Jahre gelten als nicht erreichbar (sonst ungültiges Datum bei einem Defizit nahe 0); bei weniger als 0,4 kg Spanne
     zeigt die y-Achse rund 1 kg (im Original stimmte die Beschriftung bei einer einzelnen Messung wie 79,6 kg nicht); über ein Jahr trägt die x-Achse die Jahreszahl; Antippen zeigt die Tageswerte
   - `src/domain/weeks.ts` (Kategorien, Tageszellen, Fächer, Wochenkarten), `src/domain/streak.ts`, `src/domain/streakTexts.ts` (Texte unverändert aus dem Original),
     `src/ui/{WeekFan,StreakCard,WeeksScreen}.tsx`; Route `#/wochen`. Startseite und Wochenliste rechnen jedes Mal ab dem Starttag, auch mit gut drei Jahren Daten unter einer halben Sekunde
6. Barcode, Zutaten mit BLS-Suche, Portionsgrößen, Getränke-Katalog, Foto-KI — **fertig**
   - `src/domain/product.ts` (Antwort auswerten, Produktkarte), `src/data/products.ts` (Abfrage), `src/ui/scanner.ts` (Kamera, `BarcodeDetector`), `src/ui/BarcodeScreen.tsx`; Route `#/mahlzeiten/barcode`.
     Browser ohne `BarcodeDetector` (Firefox, Safari) bieten nur die Eingabe der Nummer. Zu lange Produktnamen werden auf 60 Zeichen gekürzt. „Quellen“ in den Einstellungen nennt Open Food Facts; BLS steht dort ebenfalls.
     CORS von Open Food Facts geprüft (erlaubt jede Herkunft). Scannen auf dem Handy vom Nutzer bestätigt
   - Zutaten: `src/domain/composition.ts` (Regeln R1–R9, D-102, D-104), `src/domain/food.ts` (Suche), `src/data/foodCatalog.ts` (lädt `public/bls_4_0.tsv`, im Precache, also offline), `src/ui/MealPage.tsx`, `src/ui/FoodDialog.tsx`.
     Route `#/mahlzeiten/zutaten` mit `eintrag`, `kopie`, `gericht` (Id oder `neu`) oder nichts (neue Mahlzeit).
     Bewusste Abweichungen: eine Seite statt Vorschlag und Bearbeiten; neue Mahlzeiten werden beim Speichern neu verankert, sonst wären Portion und „Zurücksetzen“ später wirkungslos; die Suche ordnet alle Treffer statt nur der ersten 200
     Wie im Original durchsucht der Getränke-Katalog nur die BLS-Gruppen N und P; reine Säfte (Gruppen F, G) und Milch (M) fehlen dort
   - Foto-KI: `src/domain/estimate.ts` (Prompt, Antwort auswerten, BLS-Abgleich), `src/domain/aiModels.ts` (Modellliste), `src/data/ai.ts` (Keys, Anfragen), `src/ui/photo.ts` (verkleinern),
     `src/ui/PhotoScreen.tsx` (Route `#/mahlzeiten/foto`), `src/ui/AiSection.tsx` (Einstellungen → KI). Keys liegen in `kv` unter `openrouter_api_key` und `gemini_api_key`, nie in der Sicherung.
     Mit nachgestellten Antworten getestet; mit echtem Key noch nicht. Ob die voreingestellten Modelle taugen, muss sich zeigen
     Bewusste Abweichungen: Kamera startet nicht von selbst (der Browser verlangt ein Tippen); fehlender Key wird gleich gemeldet; der erste Key wählt ein Modell seines Anbieters;
     60 statt 30 Sekunden Wartezeit; OpenRouter-Fehler mit Status 200 werden erkannt; kein Gemini Nano
7. CSV-Export — **fertig**; Barrierefreiheit, Feinschliff, optional Web Push (Abend-Erinnerung) — offen
   - `src/domain/csv.ts` (Tabellen und ZIP ohne Bibliothek), `src/data/csvExport.ts`; Knopf in Einstellungen → Daten.
     Bewusste Abweichung: Namen, die mit `=`, `+`, `-` oder `@` beginnen, bekommen ein `'` vorangestellt, damit Excel sie nicht als Formel ausführt

## Nächster Schritt
Phase 7 (Feinschliff, Barrierefreiheit, Abend-Erinnerung). Rückmeldung zur Foto-KI mit echtem Key abwarten.

## Für später notiert (Entscheidungen des Nutzers)
- Eigene Domain: Umzug nach `kilocoach.dipe.de` läuft (Dezember 2026). Der Build nutzt relative Pfade und läuft unter beiden Adressen. Es fehlen Custom Domain bei GitHub, CNAME auf `dipe.github.io` und HTTPS.
  Der Browser-Speicher zieht nicht mit um: vorher JSON-Sicherung exportieren, danach importieren und API-Key neu eintragen. Bis dahin können andere Seiten unter `dipe.de` den Key lesen; danach den Hinweis in `src/ui/AiSection.tsx` anpassen.
- Lebensmittelsuche verbessern: später. Bekannte Schwächen: nur Wortanfänge („Schorle“ findet „Fruchtsaftschorle“ nicht), keine Tippfehlertoleranz, reine Säfte und Milch fehlen im Getränke-Katalog.

## Nützliche Stellen im Original
- Formeln/Regeln: `core-domain/src/main/kotlin/de/apps/kilocoach/domain/` (time, energy, weight, balance, forecast, activity)
- Entscheidungen D-1 … D-11x: `docs/DECISIONS.md`; Bedienung: `docs/ANLEITUNG-NUTZUNG.md`
- KI-Aufrufe: `ai-estimation/src/main/kotlin/.../{GeminiEstimator,OpenRouterEstimator,ImagePreparer}.kt`
- BLS-Tabelle: `core-data/src/main/assets/food/bls_4_0.tsv` (liegt hier unter `public/`, CC BY 4.0, Quellenangabe nötig)
