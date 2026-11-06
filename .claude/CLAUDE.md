# CLAUDE.md – Expenses Tracker

Web-App für Privatpersonen: Einnahmen und Ausgaben erfassen, Budgets je Kategorie, Sparziele, Prognose. Die fachlichen Details stehen in `docs/SPEC.md`. Gebaut wird in Schritten nach `docs/steps/`.

## Stack

- Next.js (App Router, aktuelle stabile Version), TypeScript im `strict`-Modus, Node LTS
- PostgreSQL und Prisma (Schema in `prisma/schema.prisma`, Modell in `docs/DATA_MODEL.md`)
- Better Auth für Login, Bestätigungsmail, Passwort-Reset und Sessions
- Zod für jede Eingabe von außen
- Nodemailer (SMTP) für Mails, lokal Mailpit
- S3-kompatibler Speicher für Belege (`@aws-sdk/client-s3`), lokal MinIO
- Vitest für Tests, mit einer echten Test-Datenbank statt Mocks für Prisma
- pnpm als Paketmanager

Prüfe vor dem Installieren die aktuelle Version jeder Bibliothek und ihre Doku. Verlass dich nicht auf ältere APIs aus dem Gedächtnis.

## Frontend (ab Schritt 15)

- **Vorlage:**
  - Die Mockups in `docs/mockup/` (Format erklärt in `docs/mockup/README.md`)
  - Tokens und Animationen in `docs/DESIGN.md`
  - Layout, Texte und Diagrammformen möglichst genau übernehmen
- **Technik:**
  - Tailwind CSS mit den Tokens als CSS-Variablen
  - Motion (`motion/react`) für Animationen
  - TanStack Query für Daten im Client
  - Diagramme als eigenes SVG (`d3-scale` und `d3-shape` sind erlaubt)
- **Seiten:** Server Components, wo nichts interaktiv ist. Interaktive Teile als Client Components in `src/components/`.
- **Qualität:**
  - Jede Seite funktioniert bei 390 px Breite und mit der Tastatur
  - Diagramme haben ein `aria-label` und eine Tabellenansicht
  - `prefers-reduced-motion` wird respektiert
- **End-to-End-Tests** mit Playwright (`pnpm e2e`) gegen die Seed-Daten, mit fester Systemzeit 12.10.2026.

## Design-Skills (Frontend, ab Schritt 15)

Wenn installiert, werden diese Skills so eingesetzt. Fehlt einer, wird der Teil übersprungen und in `docs/PROGRESS.md` vermerkt.

- **Rangfolge:** Mockup (`docs/mockup/`) und `docs/DESIGN.md` haben immer Vorrang. Die Skills verfeinern innerhalb dieses Rahmens. Farbpalette, Schrift, Ecken (0) und Seitenaufbau werden nicht ohne mein OK geändert. Widersprüche zwischen Skills: nachfragen.
- **Impeccable:**
  - Einmal zu Beginn von Schritt 15: `/impeccable init`. Als Produktkontext dienen `docs/SPEC.md` und `docs/DESIGN.md`. Kontext: Produkt-UI, kein Marketing.
  - Nach jeder fertigen Seite: `/impeccable critique <seite>` und `/impeccable audit <seite>`. Die Funde zeigen; behoben wird alles, was nicht gegen die Rangfolge verstößt. Danach `/impeccable polish <seite>`.
- **frontend-design** (Anthropic): für Entscheidungen, die das Mockup offenlässt, etwa leere Zustände, Dialoge, Fehlerseiten, Ladezustände.
- **Superdesign:**
  - Nur an den Haltepunkten und nur, wenn ich es anfordere: von einer Seite 2 bis 3 Varianten auf dem Superdesign-Canvas erzeugen. Ausgangspunkt ist das Mockup.
  - Ich wähle eine Variante, erst dann wird umgesetzt. Jede Generierung kostet Credits; nie ungefragt starten.
- **Playwright-MCP:** Jede fertige Seite bei 1440 und 390 px selbst ansehen und mit dem Mockup vergleichen, bevor der Schritt als fertig gilt.

## Ordnerstruktur

```
src/
  app/                 # Next.js-Routen: (auth)/, (app)/, API unter app/api/**/route.ts
  components/          # ui/, charts/ und Seiten-Bausteine (ab Schritt 15)
  content/             # Glossar und andere Texte
  server/
    domain/            # reine Fachlogik ohne I/O (Budget, Prognose, Anomalie, Abschluss)
    services/          # Anwendungsfälle: Prisma-Zugriff und Aufruf der Domain-Funktionen
    auth/              # Better-Auth-Konfiguration, requireUser()
    mail/              # Mail-Versand und Vorlagen (deutsch)
    storage/           # S3-Client für Belege
    jobs/              # Monatsabschluss, wiederkehrende Buchungen
  lib/                 # geteilte Helfer: money.ts, dates.ts, errors.ts, validation.ts
prisma/
tests/                 # spiegelt die src-Struktur
docs/
```

## Feste Regeln

1. **Geld** ist immer ein Integer in Cent (`amountCents`). Niemals `float`. Formatiert wird nur an der Oberfläche oder im Export (`de-DE`, „1.234,56 €“). Ausgaben sind in der Datenbank positiv; die Art steht im Feld `type`.
2. **Zeit:** Gespeichert wird in UTC. Monate und Tage werden in `Europe/Berlin` berechnet. Ein Monat wird als `YYYY-MM` übergeben. Datumslogik liegt nur in `src/lib/dates.ts`.
3. **Mandantentrennung:** Jede Abfrage filtert nach `userId` aus der Session. Niemals eine `userId` aus dem Request übernehmen. Für jeden Endpunkt gibt es einen Test, der prüft, dass Nutzer B die Daten von Nutzer A nicht sieht und nicht ändern kann (Antwort 404).
4. **Fachlogik** gehört als reine, getestete Funktion nach `src/server/domain/`. Route Handler bleiben dünn: authentifizieren, validieren, Service aufrufen, antworten.
5. **Fehlerformat** für jede API: `{ "error": { "code": "VALIDATION_ERROR", "message": "…", "details": … } }` mit passendem HTTP-Status. Meldungen an Nutzer sind auf Deutsch, Codes auf Englisch.
6. **Benennung:** Code, Bezeichner und Commits auf Englisch. Texte für Nutzer (Mails, Fehlermeldungen, Export) auf Deutsch, in einfacher Sprache und ohne Fachjargon.
7. **Datenschutz:** Keine Finanzdaten, Belege oder Passwörter in Logs. Mails nur zur Kontobestätigung und zum Passwort-Reset (laut Doku keine Benachrichtigungs-Mails).
8. **Keine Geheimnisse im Repo.** Alle Konfiguration kommt aus `.env`, geprüft mit Zod in `src/lib/env.ts`. `.env.example` wird gepflegt.
9. **Migrationen** nur mit `prisma migrate dev --name <beschreibung>`. Bestehende Migrationen nie bearbeiten.
10. **Tests** sind Teil jedes Schritts. Ein Schritt ist erst fertig, wenn `pnpm test`, `pnpm lint` und `pnpm typecheck` ohne Fehler durchlaufen.

## Befehle

```
pnpm dev               # Next.js lokal
pnpm test              # Vitest (nutzt DATABASE_URL_TEST)
pnpm e2e               # Playwright (ab Schritt 15)
pnpm lint / pnpm typecheck
docker compose up -d   # Postgres, Mailpit (http://localhost:8025), MinIO (http://localhost:9001)
pnpm db:migrate        # prisma migrate dev
pnpm db:seed           # Demodaten aus dem Mockup
pnpm db:reset          # Datenbank neu aufsetzen und Seed einspielen
```

## Arbeitsweise

- Der Fortschritt steht in `docs/PROGRESS.md`. Lies diese Datei zu Beginn jeder Sitzung und aktualisiere sie nach jedem Schritt.
- Lies vor jedem Schritt die verlinkten Abschnitte in `docs/`.
- Wenn die Spezifikation eine Frage offenlässt, frag nach, statt zu raten. Notiere die Antwort in `docs/DECISIONS.md`.
- Am Ende eines Schritts: Akzeptanzkriterien einzeln prüfen, kurz zusammenfassen, was gebaut wurde, und mit einer aussagekräftigen Commit-Nachricht committen.
