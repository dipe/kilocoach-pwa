# Kilocoach PWA

PWA-Nachbau der Android-App Kilocoach. Zuerst lesen: `docs/PROJECT.md` (Ziel, Entscheidungen, Stand, Offenes) und `docs/ARCHITECTURE.md` (Aufbau, Regeln, Module).
Ändert sich die Bedienung, `docs/BEDIENUNGSANLEITUNG.md` mitziehen.
Jede Abweichung vom Original (entfallen, dazugekommen, anders gelöst) in `docs/PROJECT.md` unter „Abweichungen vom Original“ festhalten.

- `npm test` (Vitest), `npm run typecheck`, `npm run build`
- `src/domain` ist reine Logik ohne Browser-APIs; jede Formel bekommt Tests mit den Werten aus den Originaltests.
- Logische Tage sind Strings `YYYY-MM-DD` (`LogicalDate`), Tageswechsel 03:00 Wanduhrzeit.
- UI-Texte auf Deutsch.
