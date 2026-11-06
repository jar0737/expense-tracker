# Schritt 01: Projekt-Setup

**Ziel:** Ein lauffähiges Next.js-Projekt mit Datenbank, Mailserver und Dateispeicher in Docker, dazu Linting, Typprüfung und Tests.

**Lies zuerst:** `CLAUDE.md` (Stack, Ordnerstruktur, Regeln).

## Aufgaben

1. Next.js mit TypeScript, App Router, `src/`-Ordner und ESLint anlegen, mit pnpm. Tailwind ist erlaubt, wird aber erst beim Frontend gebraucht.
2. `tsconfig` auf `strict: true` und `noUncheckedIndexedAccess: true` stellen. Pfad-Alias `@/*` → `src/*`.
3. Prettier mit passender ESLint-Konfiguration einrichten.
4. `docker-compose.yml` mit drei Diensten:
   - `postgres` (aktuelle Hauptversion) mit zwei Datenbanken: `expenses` und `expenses_test`
   - `mailpit`: SMTP auf 1025, Weboberfläche auf 8025
   - `minio`: API auf 9000, Konsole auf 9001; der Bucket `receipts` wird per Init-Container angelegt
5. `src/lib/env.ts`: alle Umgebungsvariablen mit Zod prüfen, bei Fehlern sofort mit einer klaren Meldung abbrechen. `.env.example` mit:
   - `DATABASE_URL`, `DATABASE_URL_TEST`
   - `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`
   - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`
   - `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`
   - `CRON_SECRET`
   - `APP_TIMEZONE=Europe/Berlin`
6. Prisma installieren und mit leerem Schema initialisieren. Das Modell kommt in Schritt 02.
7. Vitest einrichten:
   - Setup-Datei, die `DATABASE_URL_TEST` nutzt und vor jedem Testlauf die Migrationen anwendet
   - Helfer `resetDb()`, der alle Tabellen leert
8. Basis-Helfer mit Tests:
   - `src/lib/money.ts`:
     - `formatEUR(cents)` → „1.234,56 €“
     - `parseEUR("1.234,56")` → 123456; akzeptiert auch „24,5“ und „24.50“ und wirft bei Unsinn
   - `src/lib/dates.ts`:
     - `monthOf(date)` → "YYYY-MM" in Europe/Berlin
     - `monthRange(month)` → [Start, Ende) als UTC-Date
     - `addMonths(month, n)`
     - `daysInMonth(month)`
     - `isClosedMonth(month, now)`
     - Zeitzonen-Bibliothek nach aktueller Empfehlung wählen, etwa `date-fns` mit `@date-fns/tz`
   - `src/lib/errors.ts`: `AppError` mit `code` und `status`, dazu `toResponse(error)` für das Fehlerformat aus CLAUDE.md
9. `GET /api/health` prüft die Datenbank (`SELECT 1`) und antwortet mit `{ ok: true }`.
10. `package.json`-Skripte aus CLAUDE.md anlegen (`dev`, `test`, `lint`, `typecheck`, `db:migrate`, `db:seed`, `db:reset`).
11. Eine kurze `README.md` für Entwickler: Voraussetzungen, Start in 4 Befehlen.

## Akzeptanzkriterien

- [ ] `docker compose up -d && pnpm install && pnpm dev` startet ohne Fehler, und `/api/health` antwortet mit 200.
- [ ] Mailpit unter http://localhost:8025 und die MinIO-Konsole unter http://localhost:9001 sind erreichbar.
- [ ] Fehlt eine Pflicht-Variable in `.env`, bricht die App mit einer Meldung ab, die die Variable nennt.
- [ ] `pnpm test`, `pnpm lint` und `pnpm typecheck` laufen grün.

## Tests

- `money.test.ts`: Formatierung inklusive negativer Werte und 0; Parsing aller genannten Schreibweisen; Fehlerfälle.
- `dates.test.ts`:
  - Monatsgrenzen in Berliner Zeit (01.11. 00:30 Berlin gehört zu November, obwohl es in UTC noch der 31.10. 23:30 ist)
  - Sommer- und Winterzeit
  - Schaltjahr (Februar 2028)

## Nicht in diesem Schritt

Kein Datenmodell, kein Login, keine Oberfläche.
