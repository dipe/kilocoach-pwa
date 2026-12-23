# Kilocoach PWA

Inoffizieller Port der Android-App [Kilocoach](https://github.com/dgi-ct/kilocoach) (c't, MIT-Lizenz) als Progressive Web App,
im Wesentlichen mit [Claude Code](https://claude.com/claude-code) erstellt.
Zielplattform vorerst: **Chrome auf Android**. Alle Daten bleiben im Browser (IndexedDB), es gibt kein Konto und keinen Server.

## Selbst aufsetzen

Die App besteht nur aus statischen Dateien. Du brauchst Git und [Node.js](https://nodejs.org) 24, für die Tests außerdem `unzip`.

### Lokal ausprobieren

```bash
git clone https://github.com/dipe/kilocoach-pwa.git
cd kilocoach-pwa
npm ci            # Abhängigkeiten installieren
npm test          # Tests
npm run dev       # Entwicklungsserver, meist http://localhost:5173
npm run build     # Produktionsbuild nach dist/
npm run preview   # den Build lokal ansehen, auch mit Service Worker
```

### Mit GitHub Pages veröffentlichen

1. Das Repo auf GitHub in dein Konto forken und den Fork statt des Originals klonen. Mit einem kostenlosen Konto muss er öffentlich sein.
2. Im Fork unter **Settings → Pages → Build and deployment** als **Source** „GitHub Actions“ wählen.
3. Unter **Actions** die Workflows einschalten; in Forks sind sie anfangs aus.
4. Dort „Test und Veröffentlichung“ mit **Run workflow** starten. Danach testet und veröffentlicht jeder Push auf `main` von selbst (`.github/workflows/pages.yml`).

Die App läuft dann unter `https://<dein-name>.github.io/kilocoach-pwa/`. Einzustellen ist nichts: Der Build nutzt relative Pfade und passt in jeden Unterordner.

### Eigene Domain (empfohlen)

Unter `github.io` teilen sich alle deine Pages-Projekte einen Browser-Speicher, auch den API-Key der Foto-KI. Eine eigene Subdomain trennt sie.

1. Unter **Settings → Pages → Custom domain** die Subdomain eintragen, z. B. `kilocoach.example.org`.
2. Beim DNS-Anbieter für sie einen `CNAME` auf `<dein-name>.github.io` anlegen.
3. Sobald das Zertifikat da ist, **Enforce HTTPS** anhaken.

Der Browser speichert Daten je Adresse. Wer die App schon benutzt, exportiert vor dem Wechsel eine Sicherung (Mehr → Einstellungen → Daten),
importiert sie unter der neuen Adresse und trägt den API-Key neu ein.

### Anderer Webserver

`npm run build` ausführen und den Inhalt von `dist/` per HTTPS ausliefern. Ohne HTTPS funktionieren Installation, Offline-Betrieb und Kamera nicht.

### Auf dem Handy

Die Adresse in Chrome öffnen und im Menü „App installieren“ wählen. Zur Kontrolle: Die App startet im Flugmodus, zeigt keinen Speicher-Hinweis
und kann einen Barcode scannen.

## Stand

| Phase | Inhalt | Stand |
|---|---|---|
| 1 | Machbarkeit auf dem Gerät | ✔ Installation und Barcode-Scan auf dem Handy bestätigt |
| 2 | Rechenkern (`src/domain`) | ✔ Tag/Woche, Energie, Trend, Bilanz, Prognose, mit portierten Originaltests |
| 3 | Daten (`src/data`) | ✔ Dexie-Schema, Seeds, dauerhafter Speicher, JSON-Backup |
| 4 | MVP-Bildschirme | ✔ Startseite, Tagescheck, Onboarding, Profil, Zielmarke, Einstellungen, Gewicht, Mahlzeiten (manuell, Gerichte, Getränke), Aktivitäten und Backup |
| 5 | Auswertung | ✔ Tagesringe, Wochenfächer, Streak, Wochenliste, Gewichtsdiagramm und Prognose |
| 6 | Barcode (`BarcodeDetector`) und Foto-KI | ✔ Barcode, Zutaten mit BLS-Suche, Foto-KI (OpenRouter oder Gemini mit eigenem API-Key) |
| 7 | CSV, Feinschliff | CSV-Export fertig; Feinschliff offen |

## Abweichungen vom Original

- Tageswechsel, Formeln, Rundung und Datenmodell sind 1:1 übernommen; Backups (Schema 1) sind mit der Android-App austauschbar.
- Kein Health Connect (Schritte werden von Hand eingetragen), kein Gemini Nano.
- Abend-Erinnerung ist ohne Server nicht zuverlässig möglich (offen).
- Der API-Key liegt im Browser-Speicher und ist schwächer geschützt als im Android-Keystore; die CSP in `index.html`
  erlaubt nur Verbindungen zu OpenRouter, Google Gemini und Open Food Facts.

## Lizenzen

Code: MIT, nach dem Original (`LICENSE.original-kilocoach`).
`public/bls_4_0.tsv`: Max Rubner-Institut (2025), Bundeslebensmittelschlüssel (BLS) 4.0, CC BY 4.0,
DOI 10.25826/Data20251217-134202-0; übernommen sind nur die Energiewerte.
