# Fortschritt

Hinweis: `docs/…` in den Unterlagen meint `.claude/docs/…` (siehe `DECISIONS.md`).

| Nr. | Schritt | Status |
|---|---|---|
| 01 | Projekt-Setup | fertig |
| 02 | Datenbank und Seed | in Arbeit |
| 03 | Konto und Login (Haltepunkt) | offen |
| 04 | Kategorien und Budgets | offen |
| 05 | Buchungen | offen |
| 06 | Wiederkehrende Buchungen und Vorlagen | offen |
| 07 | Belege | offen |
| 08 | Übersicht und Auswertung (Haltepunkt) | offen |
| 09 | Monatsabschluss und Sparziele | offen |
| 10 | Prognose und Empfehlungen | offen |
| 11 | Warnungen | offen |
| 12 | Export | offen |
| 13 | Konto und Datenschutz | offen |
| 14 | Härtung und Abnahme (Haltepunkt) | offen |
| 15 | Frontend-Grundgerüst | offen |
| 16 | Übersicht (Haltepunkt) | offen |
| 17 | Buchungen und Erfassen | offen |
| 18 | Budgets und Sparziele | offen |
| 19 | Auswertung, Prognose und Export | offen |
| 20 | Konto, helles Design und Erklärungen | offen |
| 21 | Gesamtabnahme (Haltepunkt) | offen |

## Offene Fragen

Keine.

## Schritt 01: Plan

- Spring-Boot-Gerüst entfernen, Next.js mit pnpm anlegen (`package.json`, `tsconfig.json`, `next.config.ts`, `eslint.config.mjs`, `.prettierrc.json`, `src/app/`)
- `docker-compose.yml` und `docker/postgres/`: Postgres, Mailpit, MinIO mit Init-Container
- `src/lib/`: `env.ts`, `money.ts`, `dates.ts`, `errors.ts`; `.env.example`
- `prisma/schema.prisma`, `prisma.config.ts`, `src/server/db.ts`
- `vitest.config.ts`, `tests/` mit Setup und `resetDb()`
- `src/app/api/health/route.ts`, `src/server/services/health.ts`
- `README.md`

**Abnahme Schritt 01**

- [x] `docker compose up -d && pnpm install && pnpm dev` startet ohne Fehler, `/api/health` antwortet mit 200
- [x] Mailpit (8025) und Speicher-Konsole (9001) sind erreichbar
- [x] Fehlt eine Pflicht-Variable, bricht die App mit Exit-Code 1 ab und nennt die Variable
- [x] `pnpm test` (89 Tests), `pnpm lint`, `pnpm typecheck` grün

Für Schritt 07 vormerken: `/api/health` soll laut `API.md` auch den Speicher prüfen.
