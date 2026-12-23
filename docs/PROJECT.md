# Projekt

Ziel, Entscheidungen, Stand und Offenes. Wie der Code aufgebaut ist, steht in [ARCHITECTURE.md](ARCHITECTURE.md), die Bedienung in [BEDIENUNGSANLEITUNG.md](BEDIENUNGSANLEITUNG.md), das Aufsetzen in der [README](../README.md).

## Ziel

Die Android-App [Kilocoach](https://github.com/dgi-ct/kilocoach) (c't, MIT) als PWA nachbauen. Zielplattform ist vorerst nur **Chrome auf Android**. Später sollen **Firefox** und das **iPhone** dazukommen (siehe [Offen](#offen)).
Kein Konto, kein eigener Server, Daten nur im Browser.

## Stand

| Phase | Inhalt | Stand |
|---|---|---|
| 1 | Machbarkeit auf dem Handy | Fertig: Installation, Kamera und Barcode-Scan auf dem Gerät bestätigt |
| 2 | Rechenkern | Fertig, mit den Erwartungswerten der Originaltests |
| 3 | Daten und JSON-Backup | Fertig |
| 4 | Bildschirme zum Erfassen und Einstellen | Fertig |
| 5 | Auswertung: Ringe, Wochenfächer, Streak, Wochenliste, Diagramm, Prognose | Fertig |
| 6 | Barcode, Zutaten mit BLS-Suche, Getränke-Katalog, Foto-KI | Fertig |
| 7 | CSV-Export | Fertig |
| 7 | Barrierefreiheit | Fertig: Tastatur, Beschriftungen, Kontraste und Schrift bis 200 % im Browser geprüft |

**Noch nicht geprüft:**

- „Rezept einfügen“ mit anderen Modellen als Gemini 3.5 Flash Lite. Mit diesem kamen bei zehn echten Zutatenlisten 129 von 150 Zutaten aus dem BLS; der Rest sind fast nur Gewürze und Würzsoßen, die dort fehlen.
- Foto-KI mit einem echten API-Key, bisher nur mit nachgestellten Antworten. Ob die voreingestellten Modelle taugen, muss sich zeigen.
- Austausch einer Sicherung mit der echten Android-App. Das Format ist mit den portierten Originaltests geprüft.
- Öffnen der CSV-Tabellen in Excel.
- Bedienung mit TalkBack und mit der Schriftvergrößerung von Android auf einem echten Gerät.
- Die Schritte für einen Fork in der README.

## Entscheidungen

**Umfang**

- Formeln, Rundung (Kotlin `roundToInt` = `Math.round`), Tageswechsel 03:00 und Datenmodell kommen 1:1 aus dem Original.
- Bei Widersprüchen gilt der **Code** des Originals, nicht dessen `docs/PROJECT.md`. Die ist stellenweise überholt, z. B. bei Radfahren und Health Connect.
- Das JSON-Backup liest und schreibt das Format des Originals (Schema 1).
- Start-Getränke und -Aktivitäten haben die festen UUIDs des Originals, damit ein Import keine Dubletten erzeugt.

**Technik**

- TypeScript, React, Vite, vite-plugin-pwa, Dexie (IndexedDB) und Vitest. Möglichst wenige Abhängigkeiten: Diagramme, Symbole, ZIP und Navigation sind selbst geschrieben.
- Barcode über den `BarcodeDetector` des Browsers, kein ZXing. Danach Open Food Facts.
- Foto-KI direkt aus dem Browser über OpenRouter oder Gemini, mit eigenem API-Key.
- Hosting statisch, z. B. GitHub Pages. Der Build nutzt relative Pfade und läuft auch in einem Unterordner. Empfohlen ist eine eigene Subdomain, weil sich sonst alle Seiten der Domain den Browser-Speicher teilen. Die KI-Einstellungen weisen im Unterordner darauf hin.
- Die Bedienungsanleitung in der App entsteht beim Bauen aus `docs/BEDIENUNGSANLEITUNG.md`. Es gibt nur diesen einen Text.

**Datenschutz und Datenverlust**

- Das größte Risiko ist Datenverlust. Dagegen helfen dauerhafter Speicher (`navigator.storage.persist()`), die Sicherung und die Erinnerung daran nach 14 Tagen.
- Sicherheits-Backups vor einem Import liegen im selben Speicher wie die Daten. Sie helfen gegen einen falschen Import, nicht gegen gelöschte Browserdaten.
- API-Keys kommen nie in Sicherung, Adresse, Fehlermeldungen oder Konsole.
- Eine strenge CSP und der Verzicht auf Fremdskripte schützen den Key, so gut es im Browser geht.

**Schritte ohne Health Connect**

- „Schritte eintragen“ legt je Tag einen Eintrag „Gehen“ mit `steps` und der Quelle `MANUAL` an. Die Minuten über dem Sockel rechnen wie im Original.
- Die Android-App behandelt ihn nach einem Import als eigenen Eintrag und zählt ihre Schritte nicht zusätzlich. Importierte Health-Connect-Einträge bleiben hier nur schaltbar.

## Abweichungen vom Original

**Entfallen**

- Health Connect und Gemini Nano.
- Die Abend-Erinnerung um 22 Uhr. Ohne Server ist sie im Web nicht zuverlässig möglich. Ihre Einstellungen bleiben in der Sicherung erhalten.

**Dazugekommen**

- Erinnerung an die Sicherung und Download der Sicherheits-Backups.
- Eingabe der Barcode-Nummer von Hand. Browser ohne `BarcodeDetector` (Firefox, Safari) bieten nur sie.
- Tageswerte beim Antippen des Gewichtsdiagramms.
- Zielgewicht als gestrichelte Linie im Gewichtsdiagramm. Liegt es so weit weg, dass die y-Achse mehr als doppelt so hoch würde, steht es nur in der Legende.
- „Rezept einfügen“: Aus einer Zutatenliste entsteht ein Gericht für eine Portion. Die KI wird zweimal gefragt: Erst liest sie Lebensmittel und Gramm, dann wählt sie je Zutat aus ähnlich benannten BLS-Einträgen, die die App heraussucht. So findet „Paprikaschote“ zu „Gemüsepaprika“. Die Brennwerte kommen aus dem BLS; nur was dort fehlt, schätzt die KI. Weicht ein Eintrag um mehr als das Vierfache vom Richtwert der KI ab, gilt er als falsch. Der ergänzte Text lässt sich in die Rezeptsammlung zurückkopieren.
- „Als Text kopieren“ bei Gerichten mit Zutaten: Zutatenliste mit Kalorien für eine gewählte Zahl von Portionen.
- Bedienungsanleitung in der App unter „Mehr“ und über das „?“ an den Überschriften.
- „Alle Daten löschen“ in den Einstellungen, einschließlich API-Keys und Sicherheits-Backups.
- Fehler der Foto-KI nennen Status und Meldung des Anbieters. Der Key wird vor der Anzeige entfernt.
- Lebensmittelsuche: Treffer auch mitten im Wort („Schorle“ findet „Birnensaftschorle“), getrennt oder zusammen geschrieben („Weizenmehl“ findet „Weizen Mehl“) und, wenn sonst nichts passt, trotz Tippfehlern. Wortanfänge stehen weiter vorn. Der automatische Abgleich der Foto-KI bleibt streng wie im Original, denn dort ist ein falscher Treffer schlimmer als keiner.
- Getränke-Katalog mit Säften, Nektaren, Milch und Pflanzendrinks. Das Original durchsucht nur die BLS-Gruppen N und P.

**Anders gelöst**

- *Navigation:* Die Mahlzeiten haben drei Reiter. Foto, Zutaten und Barcode sind Knöpfe unter „Manuell“ mit eigenen Seiten.
- *Typ „Gehen“:* Wer ihn löscht, kann einen neuen Typ mit diesem Namen anlegen und wieder Schritte eintragen. Im Original fehlt er dann dauerhaft.
- *Schritte-Sockel:* Eine Änderung rechnet von Hand eingetragene Schritte von heute um. Unter dem Sockel bleibt der Eintrag mit 0 Minuten stehen.
- *Prognose:* Ziele in mehr als 100 Jahren gelten als nicht erreichbar. Sonst entsteht bei einem Defizit nahe 0 ein ungültiges Datum.
- *Diagramm:* Bei weniger als 0,4 kg Spanne zeigt die y-Achse rund 1 kg. Im Original stimmte die Beschriftung bei einer einzelnen Messung nicht immer. Über ein Jahr trägt die x-Achse die Jahreszahl.
- *Barcode:* Zu lange Produktnamen werden auf 60 Zeichen gekürzt.
- *Zutaten:* Eine Seite statt getrennter Seiten für Vorschlag und Bearbeiten. Neue Mahlzeiten bekommen beim Speichern einen neuen Ausgangsstand, sonst wären Portion und „Zurücksetzen“ später wirkungslos. Die Suche ordnet alle Treffer statt nur der ersten 200.
- *Foto-KI:* Die Kamera startet nicht von selbst, weil der Browser ein Tippen verlangt. Ein fehlender Key wird sofort gemeldet. Der erste Key wählt ein Modell seines Anbieters. Die Wartezeit beträgt 60 statt 30 Sekunden. OpenRouter-Fehler mit Status 200 werden erkannt.
- *Farbe der Aktivität:* Im hellen Design ein dunkleres Blau, weil das des Originals auf Weiß zu wenig Kontrast hat.
- *CSV:* Namen, die mit `=`, `+`, `-` oder `@` beginnen, bekommen ein `'` vorangestellt, damit Excel sie nicht als Formel ausführt.

## Offen

- **Firefox und iPhone als Ziele:** Beide haben keinen `BarcodeDetector`, für den Scan bräuchte es dort ZXing als Ersatz (rund 340 KB, nur bei Bedarf geladen). Fürs iPhone fehlt außerdem ein `apple-touch-icon`. Zu prüfen sind Installation, Kamera, Offline-Betrieb und auf dem iPhone vor allem, wie dauerhaft Safari die Daten behält.
- **Sammelimport für Rezepte** (zurückgestellt, erst „Rezept einfügen“ ausgiebig erproben): Eine Rezeptsammlung aus rund 90 einzelnen Google Docs als Textdateien einlesen, neue und geänderte Rezepte erkennen und nacheinander prüfen. Je Rezept sind zwei Anfragen nötig; das kostenlose Kontingent von Gemini begrenzt sie pro Minute, also Abstand halten und bei „ausgelastet“ warten.
- **Abend-Erinnerung:** Sie bräuchte Web Push und damit einen Server. Vorschlag: weglassen.

## Nützliche Stellen im Original

- Formeln und Regeln: `core-domain/src/main/kotlin/de/apps/kilocoach/domain/`
- Entscheidungen D-1, D-2 usw., auf die sich Kommentare im Code beziehen: `docs/DECISIONS.md`
- Regeln in eckigen Klammern wie [E1], [T2] und [G5]: `docs/PROJECT.md`
- Bedienung: `docs/ANLEITUNG-NUTZUNG.md`
- Backup-Format: `core-data/.../backup/dto/BackupDto.kt`
- KI-Aufrufe: `ai-estimation/src/main/kotlin/.../{GeminiEstimator,OpenRouterEstimator,ImagePreparer}.kt`
- Nährwerttabelle: `core-data/src/main/assets/food/bls_4_0.tsv` (hier unter `public/`, CC BY 4.0, Quellenangabe nötig)
