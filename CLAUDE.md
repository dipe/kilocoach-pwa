# Kilocoach PWA

PWA-Nachbau der Android-App Kilocoach. Stand, Entscheidungen und nächste Schritte: `docs/HANDOFF.md` zuerst lesen.

- `npm test` (Vitest), `npm run typecheck`, `npm run build`
- `src/domain` ist reine Logik ohne Browser-APIs; jede Formel bekommt Tests mit den Werten aus den Originaltests.
- Logische Tage sind Strings `YYYY-MM-DD` (`LogicalDate`), Tageswechsel 03:00 Wanduhrzeit.
- UI-Texte auf Deutsch.
