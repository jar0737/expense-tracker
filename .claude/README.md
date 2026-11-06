# Expenses Tracker – Bauanleitung für Claude Code

Dieses Paket lässt Claude Code den Expenses Tracker komplett bauen, Backend und Frontend. Die Grundlage bilden die Projektdokumentation (User Stories US-01 bis US-39) und das Dark-Mockup mit Animationen.

## Schnellstart

1. **Installieren:**
   - [Node.js LTS](https://nodejs.org)
   - [Docker Desktop](https://www.docker.com/products/docker-desktop/) (unter Windows mit WSL-2-Backend)
   - Git
   - Danach im Terminal: `corepack enable` (aktiviert pnpm)
2. Neuen Ordner anlegen, zum Beispiel `expenses-tracker`, und den gesamten Inhalt dieses Pakets hineinkopieren, inklusive des versteckten Ordners `.claude`.
3. Im Ordner: `git init`, dann Docker Desktop starten.
4. Claude Code im Ordner starten (`claude`) und den **Start-Prompt aus `KICKOFF.md`** einfügen.
5. Claude Code arbeitet die 21 Schritte ab und hält nach den Schritten 03, 08, 14, 16 und 21 an, damit du prüfen kannst. Danach geht es mit „Weiter“ oder dem Weiter-Prompt aus `KICKOFF.md` weiter.

Wird eine Sitzung zu lang, sagt Claude Code Bescheid. Dann `/clear` eingeben und den Weiter-Prompt verwenden; der Fortschritt steht in `docs/PROGRESS.md`.

## Inhalt

| Datei | Zweck |
|---|---|
| `KICKOFF.md` | Start-, Weiter- und Prüf-Prompt zum Einfügen |
| `CLAUDE.md` | Projektgedächtnis: Stack, Regeln, Befehle; Claude Code liest es automatisch |
| `.claude/settings.json` | Erlaubt Routinebefehle (pnpm, docker compose, git commit) ohne Rückfrage; `git push` und das Lesen von `.env` sind gesperrt |
| `docs/SPEC.md` | Fachliche Regeln: Übertrag, Prognose, Empfehlungen, Warnungen, Demodaten |
| `docs/DATA_MODEL.md` | Datenmodell |
| `docs/API.md` | Schnittstellen mit Beispielantworten |
| `docs/DESIGN.md` | Farben (Dunkel und Hell), Schrift, Animationen mit Zeiten |
| `docs/mockup/` | Die 12 Screens aus dem Design-Canvas als Vorlage |
| `docs/DECISIONS.md` | Entscheidungslog, wird von Claude Code ergänzt |
| `docs/steps/01–21` | Ein Arbeitsschritt pro Datei mit Akzeptanzkriterien und Tests |

## Schritte

| Nr. | Schritt | Deckt ab |
|---|---|---|
| 01 | Projekt-Setup | Grundgerüst, Docker, Tests |
| 02 | Datenbank und Seed | Datenmodell, Demodaten aus dem Mockup |
| 03 | Konto und Login | US-01, US-22, QA-03 |
| 04 | Kategorien und Budgets | US-06, US-24 |
| 05 | Buchungen | US-05, US-07, US-08 |
| 06 | Wiederkehrende Buchungen und Vorlagen | Automatische Zuordnung, US-26 |
| 07 | Belege | Belege hochladen |
| 08 | Übersicht und Auswertung (Daten) | US-03, US-04, US-39 |
| 09 | Monatsabschluss und Sparziele | Sparsumme, US-27 |
| 10 | Prognose und Empfehlungen | Prognose, Budget-Empfehlungen |
| 11 | Warnungen | Budget, ungewöhnliches Ausgabeverhalten |
| 12 | Export | PDF und CSV |
| 13 | Konto und Datenschutz | US-02, US-23, DSGVO |
| 14 | Härtung Backend | Sicherheit, Performance |
| 15 | Frontend-Grundgerüst | Design-System, Navigation, Diagramme, Login-Seiten |
| 16 | Übersicht | Startseite mit Lade-Animation |
| 17 | Buchungen und Erfassen | Liste, Erfassung, Belege, Monatserfassung, Handy |
| 18 | Budgets und Sparziele | Verwaltung, Empfehlungen, Löschdialog |
| 19 | Auswertung, Prognose, Export | Analyse-Seiten |
| 20 | Konto, Hell/Dunkel, Erklärungen | US-28, US-25 |
| 21 | Gesamtabnahme | Barrierefreiheit, QA-01, Browser, Mockup-Abgleich |

## Getroffene Entscheidungen

- **Framework und Datenhaltung:** Next.js mit TypeScript, PostgreSQL mit Prisma.
- **Login:** Better Auth, mit Bestätigungsmail.
- **Lokale Dienste:** Mailpit für Mails, MinIO für Belege.
- **Frontend:** Tailwind, Motion für Animationen, Diagramme als eigenes SVG.
- **Rechnen:** Beträge in Cent, Zeitzone Europe/Berlin.

Die Begründungen stehen in `docs/DECISIONS.md`. Wenn du etwas ändern willst, dann vor dem Start.

## Kosten und Dauer

Das ist ein großes Projekt. Rechne mit mehreren Sitzungen über einige Tage und einem spürbaren Verbrauch deines Claude-Kontingents. Die Haltepunkte sind bewusst gesetzt, damit du früh eingreifen kannst, bevor viel auf einem Fehler aufbaut.
