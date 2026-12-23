# Kilocoach PWA

Inoffizieller Port der Android-App [Kilocoach](https://github.com/dgi-ct/kilocoach) (c't, MIT-Lizenz) als Progressive Web App,
im Wesentlichen mit [Claude Code](https://claude.com/claude-code) erstellt.
Zielplattform vorerst: **Chrome auf Android**. Alle Daten bleiben im Browser (IndexedDB), es gibt kein Konto und keinen Server.

## Loslegen

```bash
npm install
npm test          # Rechenkern und Datenbank
npm run dev       # Entwicklungsserver
npm run build     # Produktionsbuild nach dist/
```

Fürs Handy: <https://dipe.github.io/kilocoach-pwa/> in Chrome öffnen und „App installieren“ wählen.
Jeder Push auf `main` wird getestet und dort veröffentlicht (`.github/workflows/pages.yml`).
Für andere Hosts `npm run build` und `dist/` per HTTPS ausliefern, auch in einem Unterordner; Service Worker und Kamera brauchen HTTPS.

## Stand

| Phase | Inhalt | Stand |
|---|---|---|
| 1 | Machbarkeit auf dem Gerät | Checkliste unten |
| 2 | Rechenkern (`src/domain`) | ✔ Tag/Woche, Energie, Trend, Bilanz, Prognose, mit portierten Originaltests |
| 3 | Daten (`src/data`) | ✔ Dexie-Schema, Seeds, dauerhafter Speicher, JSON-Backup |
| 4 | MVP-Bildschirme | ✔ Startseite, Tagescheck, Onboarding, Profil, Zielmarke, Einstellungen, Gewicht, Mahlzeiten (manuell, Gerichte, Getränke), Aktivitäten und Backup |
| 5 | Auswertung | ✔ Tagesringe, Wochenfächer, Streak, Wochenliste, Gewichtsdiagramm und Prognose |
| 6 | Barcode (`BarcodeDetector`) und Foto-KI | ✔ Barcode, Zutaten mit BLS-Suche, Foto-KI (OpenRouter oder Gemini mit eigenem API-Key) |
| 7 | CSV, Feinschliff | CSV-Export fertig; Feinschliff offen |

## Checkliste Phase 1 (auf dem Android-Handy)

- [ ] App installiert sich, startet offline (Flugmodus) und zeigt keinen Speicher-Hinweis
- [ ] `BarcodeDetector` mit Format `ean_13` vorhanden
- [ ] Kamera per `getUserMedia` (Rückkamera) und Foto per `<input type="file" capture>`
- [ ] Browser-Aufrufe (CORS) an `openrouter.ai`, `generativelanguage.googleapis.com`, `world.openfoodfacts.org`

## Abweichungen vom Original

- Tageswechsel, Formeln, Rundung und Datenmodell sind 1:1 übernommen; Backups (Schema 1) sind mit der Android-App austauschbar.
- Kein Health Connect (Schritte werden von Hand eingetragen), kein Gemini Nano.
- Abend-Erinnerung ist ohne Server nicht zuverlässig möglich (offen).
- Der API-Key liegt im Browser-Speicher und ist schwächer geschützt als im Android-Keystore; die CSP in `index.html`
  erlaubt nur die drei Dienste oben.

## Lizenzen

Code: MIT, nach dem Original (`LICENSE.original-kilocoach`).
`public/bls_4_0.tsv`: Max Rubner-Institut (2025), Bundeslebensmittelschlüssel (BLS) 4.0, CC BY 4.0,
DOI 10.25826/Data20251217-134202-0; übernommen sind nur die Energiewerte.
