# Kilocoach – Bedienungsanleitung

Diese Anleitung erklärt, wie du Kilocoach im Alltag benutzt. Du brauchst dafür kein Technikwissen. Wie man die App selbst auf einen Webserver bringt, steht in der [README](../README.md#selbst-aufsetzen).

Die Namen von Tabs, Knöpfen und Karten stehen hier in „Anführungszeichen“, genau so, wie du sie in der App siehst.

> Grundlage ist die Nutzungsanleitung der Android-App [Kilocoach](https://github.com/dgi-ct/kilocoach) (c't, MIT-Lizenz). Sie ist an diese Web-App angepasst und ergänzt. Was anders ist als in der Android-App, steht in [Abschnitt 13](#13-unterschiede-zur-android-app).

## Inhaltsverzeichnis

1. [Was die App macht](#1-was-die-app-macht)
2. [Installieren und aktualisieren](#2-installieren-und-aktualisieren)
3. [Erster Start und Profil anlegen](#3-erster-start-und-profil-anlegen)
4. [Navigation: die Tabs und „Mehr“](#4-navigation-die-tabs-und-mehr)
5. [Die Startseite](#5-die-startseite)
6. [Mahlzeiten erfassen](#6-mahlzeiten-erfassen)
7. [Getränke](#7-getränke)
8. [Aktivitäten](#8-aktivitäten)
9. [Gewicht](#9-gewicht)
10. [Der Tagescheck](#10-der-tagescheck)
11. [Zielmarke und Einstellungen](#11-zielmarke-und-einstellungen)
12. [Daten sichern und umziehen](#12-daten-sichern-und-umziehen)
13. [Unterschiede zur Android-App](#13-unterschiede-zur-android-app)
14. [Häufige Fragen und Tipps](#14-häufige-fragen-und-tipps)

---

## 1. Was die App macht

Kilocoach rechnet für jeden Tag aus, ob du mehr oder weniger gegessen hast, als dein Körper verbraucht. Das Ergebnis heißt **Bilanz**.

- **Verbrauch** = Grundumsatz × Basisfaktor + Aktivitäten
  - Der **Grundumsatz** ist die Energie, die dein Körper in Ruhe braucht. Die App berechnet ihn aus Größe, Alter, Geschlecht und deinem Trendgewicht.
  - Der **Basisfaktor** deckt deinen normalen Alltag ab, also alles außer Sport.
  - **Aktivitäten** sind Sport, Bewegung und Schritte, die du einträgst.
- **Zufuhr** = alles, was du isst und trinkst.
- **Bilanz** = Zufuhr minus Verbrauch.
  - Ein **Minus** (zum Beispiel −300 kcal) heißt: Du hast weniger gegessen, als du verbraucht hast. Das ist ein **Defizit**.
  - Ein **Plus** heißt: Du hast mehr gegessen als verbraucht. Das ist ein **Überschuss**.

Dazu kommen:

- Ein **Zieldefizit** pro Tag, das du dir selbst setzt.
- Ein **Gewichtstrend**: eine ruhige Linie durch deine Messungen, die Schwankungen von Tag zu Tag glättet.
- Eine **Prognose**, wann du dein Zielgewicht erreichen könntest. Sie ist immer nur eine Schätzung.

**Deine Daten bleiben in deinem Browser.** Es gibt kein Konto und keine Cloud. Nur in zwei Fällen gehen Eingaben von dir ins Internet, und nur, wenn du es selbst auslöst:

- Bei der **Foto-Schätzung** geht das verkleinerte Foto an OpenRouter oder Google Gemini. Ort und Aufnahmedaten werden vorher entfernt. Die App speichert das Foto nicht.
- Beim **Barcode** geht die Nummer an Open Food Facts.

Weil die Daten nur in diesem einen Browser liegen, ist eine regelmäßige **Sicherung** wichtig (siehe [Abschnitt 12](#12-daten-sichern-und-umziehen)).

Die App ersetzt keine ärztliche oder ernährungsfachliche Beratung.

---

## 2. Installieren und aktualisieren

Gedacht ist die App für **Chrome auf Android**. Sie läuft auch in anderen aktuellen Browsern, dort aber ungetestet und teils ohne Barcode-Scan.

**So installierst du sie:**

1. Öffne die Adresse der App in Chrome.
2. Tippe auf das Menü mit den drei Punkten und wähle „App installieren“. Je nach Version heißt der Punkt „Zum Startbildschirm hinzufügen“.
3. Starte Kilocoach ab jetzt über das neue Symbol.

Nach dem ersten Öffnen funktioniert die App auch **ohne Internet**. Nur Foto-Schätzung und Barcode-Suche brauchen eine Verbindung.

**Updates:** Gibt es eine neue Version, erscheint oben „Eine neue Version ist da.“ mit dem Knopf **„Neu laden“**. Deine Daten bleiben dabei erhalten. Schließe vorher ein offenes Formular, denn nicht gespeicherte Eingaben gehen beim Neuladen verloren.

**Hinweis zum Speicher:** Steht oben „Der Browser hat dauerhaften Speicher nicht zugesagt.“, darf der Browser die Daten löschen, wenn der Speicher knapp wird. Meist verschwindet der Hinweis, wenn du die App installierst. Sichere bis dahin besonders regelmäßig.

> **Vorsicht:** Löschst du in Chrome die Websitedaten, sind auch deine Einträge weg. Beim Deinstallieren kann Chrome anbieten, die Daten mitzulöschen. Mache vorher eine Sicherung.

---

## 3. Erster Start und Profil anlegen

Beim ersten Start erscheint **„Willkommen bei Kilocoach“**. Vier Angaben genügen. Daraus berechnet die App deinen Grundumsatz.

**So legst du dein Profil an:**

1. Gib deine **„Größe (cm)“** ein.
2. Gib dein **„Geburtsjahr“** ein.
3. Wähle bei **„Geschlecht“** „männlich“ oder „weiblich“.
4. Gib dein aktuelles **„Gewicht (kg)“** ein. Ein Komma ist erlaubt, zum Beispiel 80,5.
5. Tippe auf **„Weiter“**. Der Knopf ist erst aktiv, wenn alle Angaben gültig sind.

| Feld | Erlaubt | Was es bewirkt |
|---|---|---|
| Größe (cm) | 120 bis 230 | Geht in den Grundumsatz und in die Untergrenze des Zielgewichts ein. |
| Geburtsjahr | So, dass du zwischen 14 und 100 Jahre alt bist | Das Alter geht in den Grundumsatz ein. |
| Geschlecht | männlich oder weiblich | Geht in den Grundumsatz ein. |
| Gewicht (kg) | 30 bis 300 | Wird deine erste Messung und dein Startgewicht. |

**Was beim Speichern passiert:**

- Der heutige Tag wird dein **Starttag**. Die Auswertungen beginnen an diesem Tag.
- Dein Gewicht wird als erste Messung gespeichert.
- Der **Basisfaktor** startet bei 1,20.
- Das **Zieldefizit** startet bei 300 kcal pro Tag. Ist der Spielraum zu klein, startet es niedriger oder bei 0 (siehe [11.1](#111-zielmarke-zieldefizit-und-zielgewicht)).

Hast du schon eine Sicherung, lege trotzdem zuerst ein Profil an und importiere sie danach mit „Ersetzen“ (siehe [12.3](#123-sicherung-einlesen)).

**Profil später ändern:** Öffne „Mehr“, dann „Profil“ und tippe auf „Bearbeiten“. Du kannst Größe, Geburtsjahr und Geschlecht ändern. Das Gewicht änderst du im Tab „Gewicht“.

Im „Profil“ siehst du außerdem:

- „Ist“: dein letztes gemessenes Gewicht mit BMI,
- „Trend“: dein Trendgewicht,
- „Grundumsatz (Berechnungsbasis, aus Trend)“,
- „Startgewicht“ mit dem Datum.

---

## 4. Navigation: die Tabs und „Mehr“

Unten siehst du fünf Tabs:

| Tab | Wofür |
|---|---|
| **Start** | Wochenfächer, Tagesringe, Streak und Schnellzugriffe |
| **Mahlzeiten** | Essen und Getränke eintragen |
| **Aktivitäten** | Sport, Bewegung und Schritte eintragen |
| **Gewicht** | Messungen, Trend, Diagramm und Prognose |
| **Mehr** | „Profil“, „Zielmarke“, „Einstellungen“ und diese „Anleitung“ |

Gut zu wissen:

- Ein Tipp auf einen Tab zeigt immer dessen erste Seite, bei „Mahlzeiten“ und „Aktivitäten“ mit dem heutigen Tag.
- Auf Unterseiten führt der Link „‹“ oben links zurück.
- Die Zurück-Geste führt Schritt für Schritt zur vorigen Seite.

**Hilfe in der App:** Diese Anleitung findest du auch unter „Mehr“ → „Anleitung“, auch ohne Internet. Das **„?“** neben einer Überschrift öffnet den passenden Abschnitt in einem Fenster. Was du gerade eingibst, bleibt dabei erhalten.

**Bedienungshilfen:** Die App lässt sich mit der Tastatur und mit Screenreadern bedienen und passt sich einer größeren Schrift an. Die Schriftgröße stellst du in Chrome unter „Einstellungen“ → „Bedienungshilfen“ ein.

**Die Datumszeile:** In „Mahlzeiten“, „Aktivitäten“ und im „Tagescheck“ steht oben das Datum. Mit den Pfeilen blätterst du tageweise, ein Tipp auf das Datum öffnet den Kalender. Möglich ist jeder Tag von deinem Starttag bis heute. Alles, was du einträgst, landet auf dem Tag, der dort steht. Daneben führt in „Mahlzeiten“ und „Aktivitäten“ der Link „Tagescheck“ zur Übersicht dieses Tages.

---

## 5. Die Startseite

Oben steht zum Beispiel **„Woche 3“**. Die Zahl zählt die Wochen seit deinem Starttag. Einige der folgenden Hinweise erscheinen nur, wenn sie nötig sind.

### 5.1 Hinweise

- **Vortage ohne Einträge:** Hast du in den letzten 7 Tagen an einem Tag nichts eingetragen, steht hier zum Beispiel „2 Vortage ohne Einträge“. Ein Tipp öffnet den Tagescheck des ältesten dieser Tage. Dort kannst du nachtragen.
- **Gewicht:** Liegt deine letzte Messung 2 Tage oder länger zurück, steht hier „Letzte Messung vor 3 Tagen“ mit dem Link **„Gewicht eintragen“**. Etwa drei Messungen pro Woche sind ein gutes Ziel.
- **Sicherung:** Liegt deine letzte Sicherung 14 Tage oder länger zurück oder hast du nach 14 Tagen noch keine, erinnert dich die App. **„Jetzt sichern“** führt zu den Einstellungen.

### 5.2 „Diese Woche“: der Wochenfächer

Der Fächer ist ein Halbkreis aus sieben Stücken von Mo bis So.

- **Die Farbe** zeigt die Bilanz des Tages:
  - **Grün**: Defizit.
  - **Rot**: Überschuss. Rot heißt hier nur „mehr gegessen als verbraucht“, nicht „schlecht“.
  - **Normale Textfarbe**: genau ±0.
  - **Grau**: ungültiger Tag oder ein sehr großes Defizit (mehr als 500 kcal).
- **Die Füllung**: Je größer die Bilanz, egal ob Plus oder Minus, desto weiter ist das Stück von innen nach außen gefüllt. Das Doppelte deines Zieldefizits füllt es ganz.
- **Nur ein Umriss**: künftige Tage und Tage ohne Einträge.
- **Dicker Rand**: heute, mit der laufenden Bilanz.

Darunter steht der **Durchschnitt (⌀)** der abgeschlossenen Tage dieser Woche, zum Beispiel „⌀ −320“, und eine Zeile wie „KW 49 · 3 von 5 Tagen“. Für den Durchschnitt braucht die App **mindestens 3 abgeschlossene Tage**. Vorher steht dort „zu wenig Daten“.

Ein Tipp auf den Fächer öffnet die Wochenauswertung (siehe [5.6](#56-wochenauswertung-wochen)).

### 5.3 „Heute“: die Tagesringe

| Ring | Bedeutung |
|---|---|
| Außen, erster Teil | „Grundverbrauch“: Verbrauch ohne Sport (Grundumsatz × Basisfaktor) |
| Außen, zweiter Teil | „Aktivität“: Verbrauch durch Aktivitäten |
| Innen | „Zufuhr“: was du bisher gegessen und getrunken hast |

Die Legende darunter nennt Farben und Werte. In der Mitte steht die **Bilanz von heute**, darunter „von …“ mit deinem Verbrauch. Ist der innere Ring kürzer als der äußere, hast du noch „Luft“. Ist er länger, hast du mehr gegessen als verbraucht.

Ein Tipp auf die Ringe öffnet den Tagescheck von heute. Ohne Einträge steht dort „Heute noch nichts erfasst“.

> Heute ist immer noch „offen“. Die Bilanz ändert sich, während du isst. Erst ab 03:00 Uhr am nächsten Tag zählt der Tag in der Auswertung.

### 5.4 „Streak“: Dranbleiben

Die Karte zeigt, wie viele Tage du **am Stück** etwas gegessen oder getrunken und eingetragen hast. Es geht nur ums Eintragen, nicht um gutes oder schlechtes Essen. Sie erscheint ab dem Tag nach deinem Starttag.

**Was zählt:**

- Ein Tag gilt als eingetragen, sobald er mindestens eine Mahlzeit oder ein Getränk hat. Aktivitäten allein genügen nicht. Auch ein ungültiger Tag unterbricht die Serie nicht.
- **Heute zählt noch nicht.** Die Serie reicht bis gestern.
- Fehlt nur gestern, **wartet** die Serie. Trägst du gestern nach, läuft sie weiter. Sonst beginnt sie von vorn.

**Was du siehst:**

1. **Flamme und Zahl**: deine aktuelle Serie in Tagen.
2. **„Woche gepflegt“**: Du hast in dieser Woche bis gestern an mindestens 5 Tagen etwas eingetragen. In einer kürzeren Startwoche genügen alle ihre Tage.
3. **Balken mit Flagge**: links die zuletzt erreichte Marke, rechts das nächste Ziel. Die Marken sind 3, 7, 14, 30, 50 und 100 Tage, danach jeder volle Hunderter.
4. **Punktkette Mo bis So**: gefüllt heißt eingetragen, die Farbe zeigt die Bilanz wie im Fächer. Ein gestrichelter Kreis ist ein vergangener Tag ohne Einträge. Ein Tipp auf einen vergangenen Tag oder auf heute öffnet den Tagescheck.
5. **Eine Textzeile** zu gestern. Die Sätze wechseln je nach Lage.

### 5.5 Schnellzugriffe

**„Mahlzeit“**, **„Aktivität“** und **„Getränk“** öffnen die passende Seite für heute. **„Tagescheck“** öffnet die Übersicht von heute.

### 5.6 Wochenauswertung („Wochen“)

Du erreichst sie mit einem Tipp auf den Wochenfächer.

**Karte „Seit Start“:**

- „Soll“: die Bilanz, die du mit deinem Zieldefizit in den abgeschlossenen Tagen erreicht hättest.
- „Ist“: die Bilanz, die du tatsächlich erreicht hast.
- „Differenz zum Plan“: Ist minus Soll, mit dem Zusatz „weniger Defizit als geplant“ oder „mehr Defizit als geplant“.

**Eine Karte pro Woche**, die neueste oben: Kalenderwoche und Zeitraum, Durchschnitt, Summe und Zahl der Tage, dazu die Tagesleiste Mo bis So:

| Anzeige | Bedeutung |
|---|---|
| Grüne Zahl, zum Beispiel −320 | Defizit |
| Rote Zahl, zum Beispiel +150 | Überschuss |
| ±0 | Genau ausgeglichen |
| Graue Zahl | Sehr großes Defizit (mehr als 500 kcal) |
| Graue Zahl mit „!“ | Ungültiger Tag, zählt nicht |
| Ein Punkt „·“ | Vergangener Tag ohne Einträge |
| Leer | Heute, Zukunft oder vor dem Start |

Ein Tipp auf einen vergangenen Tag öffnet den Tagescheck. Darunter stehen, wenn sie zutreffen:

- **„Woche gepflegt“**: Du hast an genug Tagen etwas eingetragen.
- **„Leicht im Minus“**: Der Wochendurchschnitt liegt zwischen −500 und 0 kcal.
- **„3× Tagesziel“**: So oft hast du dein Tagesziel erreicht. Das heißt: Der Tag ist abgeschlossen und die Bilanz liegt zwischen −500 kcal und 80 % deines Zieldefizits, bei einem Zieldefizit von 300 also zwischen −500 und −240.

---

## 6. Mahlzeiten erfassen

Der Tab **„Mahlzeiten“** hat unter der Datumszeile drei Reiter: **„Manuell“**, **„Liste“** und **„Getränke“** (siehe [Abschnitt 7](#7-getränke)). Im Reiter „Manuell“ findest du auch die Knöpfe für Foto, Zutaten und Barcode.

### 6.1 Reiter „Manuell“

1. Schreibe in das Feld **„Name“**, was du gegessen hast (höchstens 60 Zeichen).
2. Gib bei **„kcal“** die Kalorien ein, als ganze Zahl von 1 bis 5000.
3. Tippe auf **„Hinzufügen“**.

Darunter stehen die **„Tagessumme“** und alle Einträge des Tages.

**Einträge in der Liste:**

- Ein kleines Symbol zeigt die Herkunft (siehe [6.6](#66-herkunftssymbole)).
- Ein Tipp auf einen Eintrag öffnet **„Eintrag bearbeiten“**. Dort änderst du Name und kcal oder löschst ihn. Nach dem Löschen erscheint kurz „Eintrag gelöscht“ mit **„Rückgängig“**.
- **„Zur Gerichteliste“** übernimmt den Eintrag in deine Gerichte. Bei Getränken und bei Einträgen, die schon aus der Liste kommen, fehlt der Knopf.
- Das **„+“** rechts öffnet **„Noch einmal“**: denselben Eintrag kurz anpassen und ein zweites Mal hinzufügen, zum Beispiel für einen Nachschlag.
- Einträge mit dem Zusatz „mit Zutaten“ öffnen die Zutatenseite (siehe [6.3](#63-mit-zutaten)). Beim „+“ legst du dort eine Kopie an.
- Getränke zählen in die Tagessumme, haben aber kein „+“. Mengen änderst du am einfachsten im Reiter „Getränke“.

### 6.2 Reiter „Liste“: deine Gerichte

Die Gerichteliste ist dein persönliches Rezeptbuch mit festen Kalorien. Ein Tipp auf ein Gericht trägt es sofort für den gewählten Tag ein. Unten erscheint „Hinzugefügt“ mit **„Rückgängig“**.

- **„Neues Gericht“** legt ein Gericht mit Name und kcal an. Über **„Mit Zutaten“** im selben Fenster baust du es aus Lebensmitteln auf.
- **„Rezept einfügen“** berechnet ein Gericht aus einer kopierten Zutatenliste ([6.7](#67-rezept-einfügen)).
- **Favoriten**: Die Liste zeigt nur Gerichte mit gesetztem **Stern**.
- **„Gericht hinzufügen“** zeigt alle anderen Gerichte mit einem Suchfeld. Ein Tipp trägt das Gericht ein, der Stern holt es in die Favoriten.
- **Stift**: bearbeitet oder löscht das Gericht. Bereits erfasste Einträge bleiben erhalten.
- Ein Name darf nur einmal vorkommen.

### 6.3 „Mit Zutaten“

Hier setzt du eine Mahlzeit aus einzelnen Lebensmitteln zusammen. Du erreichst die Seite im Reiter „Manuell“ über **„Mit Zutaten“**, beim Anlegen oder Bearbeiten eines Gerichts und nach einer Foto-Schätzung.

**So geht es:**

1. Gib einen Namen ein. Was du unter „Manuell“ schon getippt hast, wird übernommen.
2. Tippe auf **„Zutat hinzufügen“** und suche das Lebensmittel bei „Suche im BLS“. BLS steht für Bundeslebensmittelschlüssel, eine Nährwertdatenbank, die in der App steckt und auch offline funktioniert.
3. Tippe auf einen Treffer, gib die Menge in Gramm ein (1 bis 2000) und tippe auf „Hinzufügen“.
4. Wiederhole das für alle Zutaten und tippe auf **„Speichern“**.

**Tipps zur Suche:** Oben stehen Lebensmittel, die mit deinem Suchwort beginnen, danach solche, in denen es vorkommt. „Schorle“ findet also auch „Birnensaftschorle“. Mehrere Wörter grenzen die Treffer ein. Passt nichts genau, zeigt die App unter „Kein genauer Treffer. Ähnlich geschrieben:“ Vorschläge, zum Beispiel bei Tippfehlern. Steht unten „Weitere Treffer – Suchbegriff verfeinern“, gibt es mehr als 200.

**Eigener Wert:** Kennst du die Kalorien von der Packung, gib sie bei „Eigener Wert kcal/100 g (0 bis 900)“ ein und tippe auf **„Übernehmen“**. Bei einer neuen Zutat schreibst du ihren Namen vorher in das Suchfeld.

**Eine Zutat austauschen:** Tippe auf ihren Namen und wähle ein anderes Lebensmittel. Die Menge bleibt gleich.

Neben jeder Zutat steht, woher der Wert kommt: **„BLS“**, **„KI-Schätzung“** oder **„eigener Wert“**.

**Mengen und Schlösser:** Ab zwei Zutaten gibt es ein Gesamtgewicht. Schlösser legen fest, was sich beim Ändern anpasst:

- Änderst du die Gramm einer Zutat, wird sie **festgehalten** (geschlossenes Schloss). Ein Tipp auf das Schloss gibt sie wieder frei.
- **Gesamtgewicht fest**: Das Gesamtgewicht bleibt gleich, die freien Zutaten gleichen aus. Geht das nicht, steht dort „Höchstens … g, solange das Gesamtgewicht … g ist“.
- **Gesamtgewicht frei**: Änderst du eine Zutat, ändert sich nur das Gesamtgewicht.
- Sind alle Mengen festgehalten, lässt sich auch das Gesamtgewicht nicht ändern, bis du ein Schloss öffnest.
- Eine neue Zutat ist zunächst festgehalten und erhöht das Gesamtgewicht, der **Papierkorb** verringert es. Die letzte Zutat lässt sich nicht löschen.

**Portion:** Bei gespeicherten Mahlzeiten, Gerichten und Foto-Schätzungen wählst du mit „klein“, „mittel“ oder „groß“ eine andere Portionsgröße. „Mittel“ ist der gespeicherte oder geschätzte Stand. Wie viel „klein“ und „groß“ sind, stellst du in den Einstellungen ein ([11.4](#114-portionsgrößen)). **„Zutaten zurücksetzen“** stellt den Ausgangsstand wieder her.

**Kalorien von Hand:** Du kannst das Feld „Kalorien (kcal)“ überschreiben. Sobald du danach Portion oder Zutaten änderst, rechnet die App wieder aus den Zutaten.

**„Zur Gerichteliste“** legt die Mahlzeit zusätzlich als Gericht ab. Gibt es den Namen schon, fragt die App, ob sie das Gericht ersetzen soll.

**„Als Text kopieren“** gibt es bei Gerichten mit Zutaten. Tippe in der Liste auf den Stift und dann auf den Knopf. Gib bei **„Portionen“** ein, für wie viele Portionen die Zutatenliste sein soll. Die App rechnet die Mengen hoch und kopiert sie mit den Kalorien. Es stehen dort die Lebensmittel und Gramm des Gerichts, nicht der Wortlaut deines Rezepts wie „2 EL Öl“. Weil das Gericht ganze Gramm je Portion speichert, können kleine Mengen leicht abweichen.

### 6.4 „Foto schätzen“

Eine KI schätzt aus einem Foto, was auf deinem Teller liegt. Dafür brauchst du einmalig einen eigenen API-Key (siehe [11.5](#115-ki-für-die-foto-schätzung)) und eine Internetverbindung.

1. Tippe im Reiter „Manuell“ auf **„Foto schätzen“**.
2. Wähle **„Foto aufnehmen“** oder **„Aus Galerie“**.
3. Du siehst das Foto und den Hinweis, an welchen Anbieter es geht. Übertragen wird es erst, wenn du auf **„Kalorien schätzen“** tippst.
4. Warte auf den Vorschlag. Das kann bis zu einer Minute dauern. Mit „Abbrechen“ stoppst du.
5. Der Vorschlag öffnet sich auf der Zutatenseite. Prüfe vor allem die Mengen und passe sie an wie in [6.3](#63-mit-zutaten) beschrieben.
6. Tippe auf **„Speichern“**. Erst dann ist die Mahlzeit eingetragen.

Findet die App eine erkannte Zutat im BLS, nimmt sie dessen Kalorienwert. Sonst gilt die Schätzung der KI. Liefert die KI nur eine Gesamtzahl, kannst du Portion, Name und Kalorien ändern, aber keine Zutaten.

| Meldung | Was du tun kannst |
|---|---|
| Für die Schätzung fehlt ein gültiger API-Key. | Den Key unter „Zu Einstellungen → KI“ eintragen oder erneuern. |
| Keine Verbindung zum Anbieter. | Netz prüfen, dann „Erneut versuchen“. |
| Das Modell ist gerade ausgelastet oder dein Kontingent ist verbraucht. | Später noch einmal versuchen oder ein anderes Modell wählen. |
| Die Antwort der KI war nicht brauchbar. | „Erneut versuchen“. |
| Das gewählte Modell ist nicht erreichbar. | In den Einstellungen unter „KI“ ein anderes Modell wählen. |
| Foto nicht lesbar. | Ein anderes Foto wählen. |

Darunter steht oft unter „Details“, was der Anbieter gemeldet hat, zum Beispiel „Status 429“ mit einer englischen Erklärung. Das hilft bei der Suche nach der Ursache. Dein API-Key steht dort nie.

„Manuell eintragen“ führt jederzeit zurück zur normalen Eingabe.

### 6.5 „Barcode scannen“

1. Tippe im Reiter „Manuell“ auf **„Barcode scannen“** und dann auf **„Scannen“**. Beim ersten Mal fragt der Browser nach der Kamera. Erlaube sie.
2. Halte den Strichcode ruhig und gut beleuchtet ins Bild.
3. Die App sucht das Produkt bei Open Food Facts und zeigt **„Name“**, **„kcal pro 100 g“** und **„Menge in g“**.
4. Trage ein, wie viel du gegessen hast. Darunter steht die berechnete Kalorienzahl.
5. Tippe auf **„Speichern“**.

Die Angaben stammen von Freiwilligen. Vergleiche sie mit der Packung und ändere sie, wenn nötig. Fehlt der Wert „kcal pro 100 g“, trägst du ihn selbst ein (0 bis 900).

Du kannst auch die Nummer unter dem Strichcode bei **„Barcode-Nummer“** eintippen (8 bis 14 Ziffern) und auf **„Produkt suchen“** tippen. In Browsern ohne Barcode-Leser, zum Beispiel Firefox oder Safari, ist das der einzige Weg.

### 6.6 Herkunftssymbole

| Symbol | Bedeutung |
|---|---|
| Kamera | Per Foto erfasst |
| Barcode | Per Barcode erfasst |
| Zettel | Manuell erfasst |
| Glas | Getränk |

Bei Einträgen aus der Gerichteliste zeigt das Symbol, wie das Gericht ursprünglich entstanden ist.

### 6.7 „Rezept einfügen“

Aus einer Zutatenliste, zum Beispiel aus deiner Rezeptsammlung, wird ein Gericht mit den Kalorien **einer Portion**. Eine KI versteht Angaben wie „2 EL Öl“ und ordnet jeder Zutat Lebensmittel und Gramm zu. Dafür brauchst du einen API-Key (siehe [11.5](#115-ki-für-die-foto-schätzung)) und Internet.

1. Kopiere die Zutatenliste, am besten mit der Zeile „für 4 Personen“. Die Zubereitung brauchst du nicht.
2. Tippe im Reiter „Liste“ auf **„Rezept einfügen“**, füge den Text ein und tippe auf **„Kalorien berechnen“**.
3. Prüfe die Zutaten. Über jeder steht die Zeile aus deinem Rezept. Ein Tipp auf das Lebensmittel tauscht es aus, die Gramm änderst du direkt. Sie gelten für das **ganze Rezept**.
4. Gib den Namen ein und prüfe die **„Portionen“**.
5. Tippe auf **„Als Gericht speichern“**. Gibt es den Namen schon, fragt die App, ob sie das Gericht ersetzen soll. So übernimmst du geänderte Rezepte.
6. **„Als Text kopieren“** kopiert dein Rezept, ergänzt um Gramm und kcal je Zeile und die Summen. Das kannst du in deine Sammlung einfügen. Später geht das auch noch beim fertigen Gericht, dann aber ohne den Wortlaut deines Rezepts ([6.3](#63-mit-zutaten)). **„Nächstes Rezept“** macht mit dem nächsten weiter.

**Woher die Kalorien kommen:** Aus dem BLS, soweit es das Lebensmittel dort gibt. Er nennt manches anders als dein Rezept, etwa „Bleichsellerie“ statt „Staudensellerie“ oder „Gemüsepaprika“ statt „Paprikaschote“. Was dort fehlt, trägt **„KI-Schätzung“**, im kopierten Text „geschätzt“. Meist sind das Gewürze und Würzsoßen, die kaum ins Gewicht fallen. Sieh bei allem anderen genauer hin.

**Worauf du achten solltest:** Bei Öl, Fleisch, Nudeln und Reis machen Fehler am meisten aus. Nudeln, Reis und Couscous werden trocken gewogen, müssen also als „roh“ zugeordnet sein. Mengen wie „1 Zwiebel“ sind geschätzt.

**„Zeilen ohne Zutat“** zeigt, was die KI nicht zugeordnet hat. Meist sind das Überschriften. Fehlt eine Zutat, ergänze sie mit „Zutat hinzufügen“.

Einen schon ergänzten Text kannst du wieder einfügen. Die App lässt die alten Angaben weg und rechnet neu. Korrekturen, die du beim letzten Mal in der App gemacht hast, sind darin nicht enthalten.

---

## 7. Getränke

Getränke findest du im Tab „Mahlzeiten“ im Reiter **„Getränke“** oder direkt über „Getränk“ auf der Startseite. Oben steht die Summe der Getränke-Kalorien des Tages.

### 7.1 Menge eintragen

Jedes Getränk hat eine Karte. Du siehst deine **Favoriten** und alles, was du an diesem Tag schon eingetragen hast.

- Ein Tipp auf einen Mengen-Knopf wie **„+ 0,33 l“** addiert diese Menge und speichert sofort. Mehrfaches Tippen zeigt ein Zähler, zum Beispiel „×2“.
- Pro Getränk und Tag sind höchstens 10 Liter möglich.
- **„Rückgängig“** nimmt den letzten Schritt zurück, solange du auf der Seite bleibst.
- **„Zurücksetzen“** setzt das Getränk für den Tag auf null.
- Der **Papierkorb** entfernt das Getränk für den Tag. Das geschieht ohne Rückfrage und lässt sich **nicht** rückgängig machen.

Fehlt ein Getränk, tippe auf **„Getränk hinzufügen“** und wähle es aus. Es bekommt dann eine Karte, die Menge trägst du dort ein.

### 7.2 Getränke verwalten

Zu Beginn gibt es Cola, Saft und Bier, keines davon als Favorit. Über **„Getränke verwalten“** passt du die Liste an. Der Stern markiert Favoriten.

**Neues Getränk anlegen:**

1. Tippe auf **„Neues Getränk“**.
2. Optional: **„Aus Katalog suchen“** übernimmt Name und Kalorien aus dem BLS. Darin stehen auch Säfte, Milch und Pflanzendrinks.
3. Prüfe **„Name“** und **„kcal pro Liter“** (1 bis 9000).
4. Wähle bei **„Mengen-Buttons (Liter)“** mindestens eine Menge.
5. Schalte **„Favorit“** ein oder aus und tippe auf „Speichern“.

> Auf Packungen stehen die Kalorien meist pro 100 ml. Mal zehn ergibt den Wert pro Liter.

Ändern und löschen kannst du ein Getränk mit einem Tipp auf seine Zeile. Änderungen gelten nur für neue Einträge. Schon erfasste behalten ihre Kalorien.

---

## 8. Aktivitäten

### 8.1 Aktivität eintragen

1. Tippe im Tab „Aktivitäten“ auf **„Aktivität hinzufügen“**.
2. Wähle bei **„Typ wählen“** die Aktivität.
3. Gib die **„Dauer (Minuten)“** ein (1 bis 600). Vorbelegt ist die Dauer deines letzten Eintrags dieses Typs, sonst 30. Du siehst sofort die geschätzten Kalorien.
4. Tippe auf **„Hinzufügen“**.

Ein Tipp auf einen Eintrag öffnet ihn zum Ändern oder Löschen. Nach dem Löschen hilft **„Rückgängig“**. Den Typ kannst du nachträglich nicht ändern. Lösche den Eintrag dafür und lege ihn neu an.

### 8.2 Schritte eintragen

Im Browser kann die App deine Schritte nicht automatisch auslesen. Trage sie am besten abends von Hand ein:

1. Lies die Tagesschritte in deiner Fitness-App oder auf deiner Uhr ab.
2. Tippe auf **„Schritte eintragen“** und gib die Zahl ein.
3. Tippe auf **„Hinzufügen“**.

Pro Tag gibt es einen Schritte-Eintrag. Tippst du noch einmal auf den Knopf, änderst du ihn.

**So wird gerechnet:** Ein normaler Tag mit etwas Bewegung steckt schon im Basisfaktor. Deshalb zählen nur Schritte **über dem Schritte-Sockel**, anfangs 3000. Je 100 Schritte darüber gelten als 1 Minute „Gehen“. Bei 8000 Schritten sind das 50 Minuten. Den Sockel stellst du in den Einstellungen ein ([11.3](#113-schritte-sockel)).

Trage einen Spaziergang entweder als „Gehen“ oder über die Schritte ein, nicht beides. Sonst zählt er doppelt.

Der Knopf braucht den Aktivitätstyp „Gehen“. Hast du ihn gelöscht, lege unter „Typen verwalten“ einen neuen Typ mit dem Namen „Gehen“ und dem MET-Wert 3,8 an.

**Importierte Schritte:** Hast du eine Sicherung aus der Android-App importiert, können Einträge mit der Quelle „Health Connect“ dabei sein. Sie lassen sich nicht bearbeiten, aber mit **„Zählt mit“** aus der Bilanz nehmen. „möglicherweise doppelt“ heißt: Am selben Tag gibt es auch einen eigenen Eintrag „Gehen“.

### 8.3 Typen und MET-Wert

Jeder Typ hat einen **MET-Wert**. Er sagt, wie anstrengend eine Aktivität ist. Ruhiges Sitzen hat den Wert 1. Die App berechnet daraus mit deinem Profil und der Dauer den **Mehrverbrauch** gegenüber der Ruhe.

Zu Beginn gibt es „Gehen“ (3,8), „Joggen“ (7,5) und „Radfahren 20 km/h“ (8,0).

Unter **„Typen verwalten“** legst du mit **„Neuer Typ“** weitere an. Der MET-Wert muss zwischen 1 und 23 liegen. Werte für deine Sportart findest du im Internet unter dem Stichwort „Compendium of Physical Activities“. Ein Typ, den noch Einträge verwenden, lässt sich nicht löschen.

Änderst du den MET-Wert, rechnet die App auch frühere Einträge dieses Typs neu.

---

## 9. Gewicht

Der Tab zeigt von oben nach unten:

1. **„Trend“**: dein Trendgewicht. Es ist die wichtigste Zahl, weil es Tagesschwankungen glättet.
2. Die **Veränderung pro Woche**, berechnet aus dem Trend von heute und dem vor 14 Tagen.
3. Das **Diagramm**.
4. Die **Prognose**.
5. Den Knopf **„Gewicht erfassen“** und die Liste der Messungen.

### 9.1 Messung eintragen, ändern, löschen

- **Eintragen:** Tippe auf **„Gewicht erfassen“**, wähle das Datum, gib das Gewicht ein (30 bis 300 kg) und tippe auf „Speichern“.
- **Ändern:** Tippe auf den **Stift**. Das Datum bleibt fest.
- **Löschen:** Tippe auf den **Papierkorb** und bestätige. Danach geht noch „Rückgängig“. Die Messung vom Starttag lässt sich nur ändern, nicht löschen.

Mehrere Messungen an einem Tag werden für den Trend gemittelt. Wiege dich am besten unter ähnlichen Bedingungen, zum Beispiel morgens.

### 9.2 Diagramm

**Punkte** sind deine Messungen, die **Linie** ist der Trend. Oben wählst du den Zeitraum: „1 W“, „2 W“, „4 W“, „3 M“ oder „Alles“. **Tippe in das Diagramm** oder ziehe mit dem Finger darüber, um Messung und Trend eines Tages zu sehen.

Hast du ein Zielgewicht festgelegt, erscheint es als **gestrichelte Linie**. Ist es noch zu weit entfernt, steht es nur unter dem Diagramm, zum Beispiel „Ziel 75,0 kg (weiter unten)“. So bleibt dein Verlauf gut erkennbar.

### 9.3 Prognose

Die Karte zeigt, wann du dein **Zielgewicht** erreichen könntest. Lege es zuerst unter „Mehr“ → „Zielmarke“ fest.

- **„Plan“**: das Datum, wenn du jeden Tag dein Zieldefizit schaffst.
- **„Aktueller Verlauf“**: das Datum nach deiner tatsächlichen Bilanz der letzten 28 Tage, dazu der mögliche Zeitraum. Dafür brauchst du mindestens 7 abgeschlossene Tage.
- „Zielgewicht bei aktuellem Verlauf nicht erreichbar“: Dein Verlauf geht nicht in Richtung Ziel.
- „Zielgewicht laut Trend erreicht“: Du bist am Ziel.

---

## 10. Der Tagescheck

Der Tagescheck zeigt auf einen Blick, was an einem Tag passiert ist. Du erreichst ihn über die Startseite, über „Tagescheck“ in der Datumszeile und über einzelne Tage in Streak und Wochenauswertung.

### 10.1 Was er zeigt

- Oben die **Datumszeile**, darunter die **Bilanz** mit „Zufuhr“ und „Verbrauch“.
- **„Mahlzeiten“**, **„Aktivitäten“** und **„Getränke“** mit Summe und Einträgen. Getränke kannst du direkt hier ändern. Ein Tipp auf einen anderen Eintrag öffnet die passende Seite für diesen Tag.
- Ganz unten den **Status** des Tages.

### 10.2 Status eines Tages

Die App legt den Status selbst fest. Einen „Abschließen“-Knopf gibt es nicht. Ein Tag läuft von **03:00 Uhr bis 03:00 Uhr**. Was du vor 03:00 Uhr einträgst, gehört noch zum Vortag.

| Statuszeile | Bedeutung |
|---|---|
| „Heute – zählt ab 03:00“ | Der Tag läuft noch. |
| „Zählt in der Auswertung“ | Der Tag ist **abgeschlossen**: vergangen und mit Essen oder Getränken. |
| „Ohne Einträge – zählt nicht“ | Vergangener Tag ohne Essen und Getränke. |
| „Ungültig (zählt nicht)“ | Vergangener Tag, an dem du **zu wenig** eingetragen hast. |

**Wann ist ein Tag ungültig?** Wenn die Zufuhr unter der **Mindestzufuhr** liegt, also unter deinem Grundumsatz minus 200 kcal. Diese Grenze lässt sich nicht ändern. Die Idee dahinter: Sehr niedrige Zahlen sind meist vergessene Einträge, und die App will keine Radikaldiäten fördern.

### 10.3 Nachtragen

Jeder Tag ab deinem Starttag lässt sich nachträglich bearbeiten:

1. Öffne den Tagescheck des Tages.
2. Tippe auf **„Mahlzeit ergänzen“**, **„Aktivität ergänzen“** oder **„Getränk ergänzen“**.
3. Trage nach, was fehlt.

Bilanz und Status werden sofort neu berechnet.

---

## 11. Zielmarke und Einstellungen

| Einstellung | Was sie bewirkt | Wo |
|---|---|---|
| Zieldefizit | Dein Tagesziel für das Minus | „Mehr“ → „Zielmarke“ |
| Zielgewicht | Ziel für die Prognose | „Mehr“ → „Zielmarke“ |
| Basisfaktor | Alltagsverbrauch zusätzlich zum Grundumsatz | „Mehr“ → „Einstellungen“ |
| Schritte-Sockel | Ab wann Schritte zählen | „Mehr“ → „Einstellungen“ |
| Portionsgrößen | Prozentwerte für „klein“ und „groß“ | „Mehr“ → „Einstellungen“ |
| KI | Key und Modell für die Foto-Schätzung | „Mehr“ → „Einstellungen“ |
| Daten | Sicherung, Import, Tabellen | „Mehr“ → „Einstellungen“ |
| Quellen | Herkunft der Nährwerte und Produktdaten | „Mehr“ → „Einstellungen“ |

Zieldefizit, Basisfaktor und Schritte-Sockel gelten **ab heute**. Frühere Tage behalten ihre Werte.

### 11.1 Zielmarke: Zieldefizit und Zielgewicht

**Zieldefizit:** Der Regler geht in 25er-Schritten von 100 bis höchstens 500 kcal pro Tag. Gespeichert wird beim Loslassen. Das Maximum ist kleiner, wenn dein Verbrauch zu wenig Spielraum über der Mindestzufuhr lässt. Maßstab ist dein Durchschnitt der letzten 14 Tage. Sind nicht einmal 100 kcal möglich, ist der Regler gesperrt. Darunter steht, wie viel du damit in 6 Monaten ungefähr abnimmst.

**Zielgewicht (optional):** Gib dein Ziel ein und tippe auf **„Übernehmen“**. Die Untergrenze entspricht einem BMI von 18,5 bei deiner Größe. Ein leeres Feld löscht das Ziel.

### 11.2 Basisfaktor

Er legt fest, wie viel mehr als deinen Grundumsatz du im Alltag ohne Sport verbrauchst. Mit „−“ und „+“ änderst du ihn in Schritten von 0,05 zwischen 1,00 und 1,60. Der Standard ist 1,20. Ein höherer Wert heißt: Du bist im Alltag aktiver, dein Verbrauch steigt.

### 11.3 Schritte-Sockel

Nur Schritte über diesem Wert zählen als Aktivität (siehe [8.2](#82-schritte-eintragen)). Einstellbar sind 0 bis 10.000 in 500er-Schritten, Standard ist 3000. Der Basisfaktor sollte einen Tag mit etwa so vielen Schritten abbilden.

### 11.4 Portionsgrößen

| Einstellung | Bereich | Standard |
|---|---|---|
| Klein | 50 bis 95 % | 75 % |
| Groß | 105 bis 200 % | 125 % |

„Mittel“ ist immer 100 %.

### 11.5 KI für die Foto-Schätzung

Für die Foto-Schätzung brauchst du einen **API-Key** bei einem der beiden Anbieter. Das ist eine Art Passwort, mit dem die App den Dienst in deinem Namen nutzt. Einer von beiden genügt.

**So richtest du ihn ein:**

1. Öffne auf dem Handy „Mehr“ → „Einstellungen“ und gehe zum Abschnitt „KI“.
2. Tippe bei „API-Key für OpenRouter“ oder „API-Key für Google Gemini“ auf den Link zum Anbieter. Melde dich dort an, lege einen Key an und kopiere ihn.
3. Füge ihn in Kilocoach in das Feld ein. „Zeigen“ macht die Eingabe sichtbar.
4. Tippe auf **„Speichern“**. Darunter steht jetzt „Key hinterlegt“.

Die App zeigt einen gespeicherten Key nie wieder an. Mit **„Key löschen“** entfernst du ihn aus dem Browser. Willst du ihn ganz sperren, lösche ihn auch beim Anbieter.

**Sicherheit:** Der Key liegt unverschlüsselt im Speicher des Browsers und ist nicht in der Sicherung enthalten. Lege am besten einen eigenen Key nur für Kilocoach an und setze, wenn möglich, ein Ausgabenlimit.

**Modell wählen:** Unter „Modell“ tippst du auf das Modell, das schätzen soll. Zu Beginn steht je eines von OpenRouter und von Google Gemini in der Liste. Mit **„Modell hinzufügen“** trägst du weitere über ihre „Modell-ID“ ein. Das Modell muss Bilder verstehen.

Kostenlose Modelle sind begrenzt und können deine Fotos zur Verbesserung ihrer Dienste nutzen. Ob eine Anfrage etwas kostet, hängt vom Modell und deinem Konto beim Anbieter ab.

---

## 12. Daten sichern und umziehen

Alles, was du einträgst, liegt nur in dem Browser, in dem du die App benutzt. Geht das Handy verloren oder werden die Browserdaten gelöscht, hilft nur eine Sicherung. Alles dazu steht unter „Mehr“ → „Einstellungen“ → „Daten“.

### 12.1 Sicherung erstellen

1. Tippe auf **„Daten exportieren (JSON)“**.
2. Die Datei `kilocoach-backup-Datum.json` landet in deinen Downloads.
3. Kopiere sie an einen anderen Ort, zum Beispiel auf deinen Rechner oder in deinen Cloud-Speicher. In den Downloads hilft sie nicht, wenn das Handy weg ist.

Die Sicherung enthält alle Einträge, Gerichte, Getränke, Aktivitätstypen, Messungen, dein Profil und die Einstellungen. **Nicht** enthalten sind API-Keys und die Modellliste. Die Datei ist nicht verschlüsselt. Behandle sie wie andere Gesundheitsdaten.

### 12.2 Auf ein anderes Gerät oder eine andere Adresse umziehen

1. Erstelle auf dem alten Gerät eine Sicherung und bringe die Datei auf das neue.
2. Öffne dort die App und lege ein Profil an. Die Werte sind egal, sie werden gleich ersetzt.
3. Importiere die Datei mit **„Ersetzen“**.
4. Trage deinen API-Key neu ein, falls du die Foto-Schätzung nutzt.

Dasselbe gilt, wenn die App unter einer neuen Internetadresse läuft, denn der Browser speichert die Daten je Adresse. Zwischen zwei Geräten gleicht die App nichts automatisch ab.

Das Dateiformat ist das der Android-App. Du kannst Sicherungen also auch von dort übernehmen oder dorthin mitnehmen.

### 12.3 Sicherung einlesen

1. Tippe auf **„Daten importieren“** und wähle die Datei.
2. Die **„Import-Vorschau“** zeigt Zeitraum und Anzahl der Einträge. Bis hierhin ändert sich nichts.
3. Wähle, was passieren soll:
   - **„Zusammenführen“**: Vorhandene Daten bleiben. Gibt es einen Eintrag doppelt, gewinnt der neuere.
   - **„Ersetzen“**: **Alle** vorhandenen Daten werden gelöscht und durch die Datei ersetzt.
4. Tippe auf **„Importieren“**.

Ist die Datei fehlerhaft, steht dort „Datei nicht importierbar“ und es wird nichts verändert.

**Sicherheits-Backups:** Vor jedem Import legt die App den bisherigen Stand ab und behält die letzten fünf. War der Import ein Fehler, lade unter **„Sicherheits-Backups“** den gewünschten Stand herunter und importiere ihn mit „Ersetzen“. Diese Backups liegen im selben Browser und schützen deshalb nicht vor gelöschten Browserdaten.

### 12.4 Tabellen für Excel und Co.

**„Tabellen exportieren (CSV)“** erstellt eine ZIP-Datei mit vier Tabellen:

| Datei | Inhalt |
|---|---|
| `tage.csv` | Je Tag: Status, Zufuhr, Aktivität, Verbrauch (TDEE), Bilanz, Trendgewicht |
| `mahlzeiten.csv` | Alle Mahlzeiten und Getränke mit Uhrzeit, kcal und Quelle |
| `aktivitaeten.csv` | Alle Aktivitäten mit Dauer und kcal |
| `gewichte.csv` | Alle Messungen |

Entpacke die ZIP-Datei und öffne die Tabellen in einem Tabellenprogramm. Sie sind zum Auswerten gedacht und lassen sich nicht wieder importieren.

### 12.5 Alle Daten löschen

Damit entfernst du alles, was Kilocoach in diesem Browser gespeichert hat: Profil, Einträge, Einstellungen, API-Keys und auch die Sicherheits-Backups. Das ist zum Beispiel sinnvoll, bevor du das Gerät weitergibst.

1. Erstelle vorher eine Sicherung ([12.1](#121-sicherung-erstellen)), wenn du die Daten noch brauchst.
2. Tippe unter „Mehr“ → „Einstellungen“ auf **„Alle Daten löschen“**.
3. Setze das Häkchen bei **„Ja, alles endgültig löschen“** und tippe auf **„Löschen“**.

Rückgängig machen lässt sich das nicht. Danach beginnt die App wieder mit dem ersten Start. Exportierte Dateien in deinen Downloads und Keys beim Anbieter bleiben bestehen.

---

## 13. Unterschiede zur Android-App

| Thema | Android-App | Diese Web-App |
|---|---|---|
| Installation | Selbst gebaute App | Im Browser öffnen und installieren |
| Schritte | Automatisch über Health Connect | Von Hand eintragen |
| Abend-Erinnerung | Benachrichtigung um 22 Uhr | Gibt es nicht |
| Foto-Schätzung | OpenRouter, Gemini oder auf dem Gerät (Gemini Nano) | OpenRouter oder Gemini |
| API-Key | Verschlüsselt gespeichert | Unverschlüsselt im Browser-Speicher |
| Foto und Barcode | Eigener Reiter „Foto“ | Knöpfe im Reiter „Manuell“ |
| Barcode | Nur scannen | Scannen oder Nummer eintippen |
| Lebensmittelsuche | Nur Wortanfänge | Auch Wortteile und Tippfehler |
| Getränke-Katalog | Ohne reine Säfte und Milch | Mit Säften, Milch und Pflanzendrinks |
| Zielgewicht im Diagramm | Nein | Gestrichelte Linie |
| Rezepte | Zutaten einzeln suchen | Zutatenliste einfügen, die KI ordnet zu |
| Anleitung | Eigenes Dokument | In der App, mit „?“ an den Überschriften |
| Erinnerung an die Sicherung | Nein | Nach 14 Tagen |
| Alle Daten löschen | Über die Android-Einstellungen | In den Einstellungen der App |

Formeln, Tageswechsel und Auswertung sind gleich.

---

## 14. Häufige Fragen und Tipps

**Mein Tag steht auf „Ungültig“. Was nun?**
Du hast weniger als die Mindestzufuhr (Grundumsatz minus 200 kcal) eingetragen. Prüfe, ob etwas fehlt, und trage es nach. Sobald die Zufuhr reicht, zählt der Tag.

**Warum steht beim Fächer „zu wenig Daten“?**
Die Wochenauswertung braucht mindestens 3 abgeschlossene Tage in der Woche. Heute zählt noch nicht.

**Ich habe nach Mitternacht noch gegessen. Auf welchen Tag kommt das?**
Bis 02:59 Uhr gilt noch der Vortag als „heute“.

**Ich war zwei Tage nicht in der App.**
Kein Problem. Der Hinweis „Vortage ohne Einträge“ führt dich zum Nachtragen.

**Warum ändert sich mein Grundumsatz?**
Er wird mit deinem **Trendgewicht** berechnet und folgt deshalb deinem Gewichtsverlauf.

**Ich finde ein Lebensmittel nicht.**
Versuche einen allgemeineren Begriff, zum Beispiel „Brötchen“ statt des genauen Namens beim Bäcker. Sonst trage einen eigenen Wert ein oder scanne den Barcode.

**Die Foto-Schätzung funktioniert nicht.**
Meist fehlt der API-Key oder das kostenlose Modell ist ausgelastet. Die Meldung sagt, woran es liegt (siehe [6.4](#64-foto-schätzen)).

**Die Kamera startet beim Barcode nicht.**
Prüfe in den Website-Einstellungen von Chrome, ob die Kamera für die App erlaubt ist. Die Nummer kannst du immer auch eintippen.

**Kann ich die App auf Handy und Rechner gleichzeitig nutzen?**
Jeder Browser hat seine eigenen Daten. Du kannst sie über Sicherung und „Zusammenführen“ von Hand abgleichen. Was du auf dem einen Gerät gelöscht hast, bringt das andere dabei aber wieder mit.

**Meine Daten sind weg.**
Prüfe zuerst, ob du die App unter derselben Adresse und im selben Browser geöffnet hast. Sind die Browserdaten gelöscht, hilft nur eine Sicherung ([12.3](#123-sicherung-einlesen)).

**Tipps für den Alltag**

- Trage direkt nach dem Essen ein. Dafür sind Favoriten und die Gerichteliste da.
- Nutze das „+“ am Eintrag für einen Nachschlag.
- Wiege dich etwa dreimal pro Woche zur gleichen Tageszeit. Der Trend sagt mehr als einzelne Werte.
- Schau auf den Wochendurchschnitt, nicht auf einzelne Tage. Ein roter Tag ist kein Drama.
- Sichere regelmäßig und vor allem vor einem Handywechsel.
- Gehe bei der Foto-Schätzung den Vorschlag kurz durch. Die KI schätzt, sie misst nicht.
