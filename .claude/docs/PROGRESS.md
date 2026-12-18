# Fortschritt

Hinweis: `docs/…` in den Unterlagen meint `.claude/docs/…` (siehe `DECISIONS.md`).

| Nr. | Schritt | Status |
|---|---|---|
| 01 | Projekt-Setup | fertig |
| 02 | Datenbank und Seed | fertig, ein Kriterium offen (siehe unten) |
| 03 | Konto und Login (Haltepunkt) | fertig |
| 04 | Kategorien und Budgets | fertig |
| 05 | Buchungen | fertig |
| 06 | Wiederkehrende Buchungen und Vorlagen | fertig |
| 07 | Belege | fertig |
| 08 | Übersicht und Auswertung (Haltepunkt) | fertig |
| 09 | Monatsabschluss und Sparziele | fertig |
| 10 | Prognose und Empfehlungen | fertig, ein Kriterium abweichend (siehe unten) |
| 11 | Warnungen | fertig |
| 12 | Export | fertig, Excel noch von Hand prüfen |
| 13 | Konto und Datenschutz | fertig |
| 14 | Härtung und Abnahme (Haltepunkt) | fertig, freigegeben am 27.11.2026 |
| 15 | Frontend-Grundgerüst | fertig |
| 16 | Übersicht (Haltepunkt) | fertig |
| 17 | Buchungen und Erfassen | fertig |
| 18 | Budgets und Sparziele | fertig |
| 19 | Auswertung, Prognose und Export | fertig |
| 20 | Konto, helles Design und Erklärungen | fertig |
| 21 | Gesamtabnahme (Haltepunkt) | fertig, wartet auf Freigabe |

## Offene Fragen

- Datenschutzerklärung und Nutzungsbedingungen fehlen; die Registrierung nennt sie ohne Link (siehe `DECISIONS.md`). Rechtstexte bitte liefern.
- `pnpm db:reset` wurde noch nie ausgeführt. Prisma verlangt dafür die Zustimmung des Nutzers, und der hat sich vorerst für „nur Seed“ entschieden. Selbst ausführen mit `! pnpm db:reset`.
- Die Erfolgsmeldung von `/request-password-reset` ist noch englisch. Das Frontend zeigt in Schritt 15 einen eigenen deutschen Text.
- HEIC-Belege behalten ihre Metadaten, auch GPS (siehe `DECISIONS.md`). Bei Bedarf später umwandeln.
- Vitest brach einmal mit „Failed to start forks worker“ ab (Exit-Code 1, Lauf 170 s statt 45 s); drei Wiederholungen waren grün. Beobachten, falls es wiederkommt.

## Schritt 21 (Stand 18.12.2026)

Branch `feature/step-21-acceptance`.

- **Startseite** `/` nach `mockup/landing-3d.html` (Task 2 des Frontend-Plans fehlte bisher): Texte, Abschnitte und Werte der Vorlage, Look der ganzen App. Die 3D-Szene ist ein Standbild aus der Vorlage (`pnpm landing:scene`, drei Bildausschnitte), ohne Bewegung. „Anmelden“ führt zu `/anmelden`, das Formular gibt die E-Mail an `/registrieren` weiter. Angemeldete landen auf `/uebersicht`.
- **Browser:** Playwright-Projekte `chromium`, `firefox`, `webkit`, `pixel`, `iphone`. Tests, die Demodaten ändern, laufen nur in Chromium; Tab-Tests nicht in WebKit (Safari-Verhalten).
- **Neue Tests:** `e2e/acceptance.spec.ts` (axe auf allen Seiten in beiden Themes, Tastatur-Durchlauf Erfassen/Budget/Export, Lade-Sequenz ≤ 1,6 s, reduzierte Bewegung), `e2e/stories.spec.ts` (US-02, US-03, US-22, Warnungen), `e2e/landing.spec.ts`, Unit-Test `adoptPrefilled`.
- **Behoben:** Säulen-Fokusziele ohne Rolle; Vorlagen-Knöpfe, deren Name nicht mit dem sichtbaren Text beginnt; Hydration-Fehler von `CountUp` bei reduzierter Bewegung; Motion blendete trotz reduzierter Bewegung; Lade-Sequenz der Übersicht 2,1 s → 1,55 s; Anmelde-Formulare verloren in WebKit vor der Hydration Getipptes; Warnungen fehlten auf der Handy-Übersicht; LCP der Übersicht 3,9 s → 0,8 s (`loading.tsx` entfernt); CLS 0,15 → 0; JS der Startseite 205 → 179 kB.
- **Betrieb:** `Dockerfile`, `.dockerignore`, README-Abschnitte Docker, Anbieter in der EU, Datenschutz.
- Details: `ABNAHME.md` (Abschnitt Frontend), `PERFORMANCE.md` (Frontend), `DECISIONS.md` (18.12.2026).

**Abnahme Schritt 21**

- [x] `pnpm test` und `pnpm e2e` in allen Browser-Projekten grün
- [x] Lighthouse-Werte in `PERFORMANCE.md`, QA-01 erreicht (LCP 0,6 bis 0,9 s, Startseite 178,8 kB JS)
- [x] axe ohne schwere Verstöße auf allen Seiten
- [x] `ABNAHME.md` abgehakt; offen bleibt nur, was der Inhaber entscheidet
- [ ] Impeccable-Critique für Schritte 19 bis 21: offen (Skill-Lauf nicht Teil dieser Sitzung)

**Zur Bestätigung:** Warnungen auf der Handy-Übersicht; Startseiten-Formular nur mit E-Mail; Startseite mit Standbild statt three.js (alle in `DECISIONS.md`, 18.12.2026).

## Vor Schritt 15 geklärt (27.11.2026)

- Startseite auf `/` nach `docs/mockup/landing-3d.html`, ohne Bewegung; angemeldete Nutzer werden zur Übersicht unter `/uebersicht` weitergeleitet.
- Der Look der Startseite (Nachtblau, Mint, Glasflächen, runde Ecken, Satoshi) gilt für die ganze App. Seitenaufbau, Texte und Diagrammformen kommen weiter aus den App-Mockups. `docs/DESIGN.md` wird in Schritt 15 entsprechend umgestellt.
- Die offenen Abweichungen von SPEC 3.4, 3.5 und 3.7 sind bestätigt (siehe `DECISIONS.md`).
- Noch offen, klein: Kamerablick der Startseite bei Scroll-Position 0; bis zur Rückmeldung gilt dieser.

## Schritt 20 (Stand 07.12.2026)

`/konto` nach `Konto.dc.html`: Profil mit Notizen, Design Dunkel/Hell/Wie das Gerät (wirkt sofort, Cookie plus Einstellung, Server rendert `data-theme`; „System“ über CSS `light-dark()` ohne Skript), Erklärungen an/aus, Warnschwelle, Anomalie-Warnung mit drei Einstellungen, Passwort ändern (Dialog, andere Geräte werden abgemeldet), Link zum Zurücksetzen, Datenexport als JSON, Abmelden, Konto löschen mit „LÖSCHEN“ und Passwort, danach `/anmelden?geloescht` mit „Dein Konto wurde gelöscht.“
Erklärungen: `src/content/glossar.ts` (7 Begriffe, höchstens zwei Sätze, getestet), `HelpTip` mit Popover (Klick, Enter, Esc, Klick daneben), sichtbar nur bei `showHelp`. Platziert bei Plan-Tempo und Übertrag (Übersicht), Budget, Auslastung, Warnschwelle (Budgets, Konto), Prognose, Fixkosten (Auswertung).
Helles Design: axe-Kontrastprüfung aller 8 App-Seiten in beiden Themes (`e2e/contrast.spec.ts`). Behoben: Text der Überschreitungszeile, Zahlen in der Heatmap (Farbe je Stufe, dunklere Grünstufe `--heat` im Hellen), beschrifteter Anteilsbalken bei Sparzielen. Kategorienfarben: `categoryColor()` liefert im Hellen eine dunklere Stufe für die vier Farben unter 3:1 (Unit-Test prüft 3:1 in beiden Themes). Screenshots aller Seiten in Hell bei 1440 und 390 px angesehen, kein seitliches Scrollen.

**Abnahme Schritt 20**

- [x] Kein Aufblitzen beim Neuladen in Hell (Server-HTML trägt `data-theme="light"`, e2e) und axe ohne Kontrastfehler in beiden Themes
- [x] Konto löschen im Browser, danach scheitert der Login (e2e)
- [x] Erklärungen per Tastatur erreichbar, Esc schließt, mit `showHelp = false` verschwunden (e2e)
- [ ] Impeccable-Critique: offen

## Schritt 19 (Stand 07.12.2026)

`/auswertung` nach `Auswertung.dc.html`: Zeitraum 3/6/12/24 Monate in der URL, Hinweis bei fehlenden Daten, Kennzahlen, Säulen pro Monat mit Budgetlinie (laufender Monat hell; beim Wechsel gleiten bestehende Säulen, neue wachsen), Monatsauswahl für die Details (Standard: letzter abgeschlossener Monat), Kalender der Tagesausgaben, Wochentag-Balken mit Satz (`weekdaySentence`), zweiseitige Balken je Kategorie, Monatstabelle.
`/prognose` nach `Prognose.dc.html`: Horizont 3/6/12 in der URL, Fächerdiagramm mit Ziellinie, gestrichelter Zieldatum-Linie und Punkt beim Erreichen, Auswahl weiterer Ziele, Überschrift und Satz aus den Daten (`goalSentences`), Kennzahlen, Säulen mit Spanne, Empfehlungstabelle mit Mini-Balken und „Empfehlungen übernehmen“, Disclaimer immer sichtbar, Export-Bereich `#export`.
Export-Dialog (`ExportForm`, `ExportDialog`, `ExportButton`) auf Übersicht und Buchungen: Inhalte per Checkbox, PDF oder CSV, Fortschritt, Download.

**Abnahme Schritt 19**

- [x] Wechsel 6 → 12 Monate: die Oktober-Säule bleibt dasselbe Element und gleitet, neue wachsen hinzu (`e2e/analysis.spec.ts`)
- [x] Notgroschen „Verzögert“ (Status nach Monat des Erreichens, Entscheidung 07.12.); einen Monat des Erreichens gibt es nach SPEC 3.5 nicht, weil das Ziel in 12 Monaten nicht erreicht wird
- [x] CSV-Export: Datei mit UTF-8-BOM und Semikolon, Buchungen der abgeschlossenen Monate (e2e); Öffnen in Excel prüft der Inhaber
- [x] Jedes Diagramm hat eine Tabellenansicht mit Beschriftung (e2e auf `/auswertung`)
- [x] 1440 und 390 px angesehen, kein seitliches Scrollen
- [ ] Impeccable-Critique: offen

**Geklärt (07.12.):** Status nach dem Monat des Erreichens wie im Mockup, siehe DECISIONS.

## Schritt 18 (Stand 07.12.2026)

`/budgets` nach `Budgets.dc.html`: Verteilungsbalken (Breite = Budget, Füllhöhe = ausgegeben, schraffiert bei Überschreitung), Regler für die Warnschwelle (speichert nach 500 ms, Status und Marken folgen sofort), Empfehlungs-Karte mit Übernehmen, Anpassen (füllt die Tabelle vor) und Ignorieren, Farbtabelle der letzten 6 Monate, Budget in der Zeile (Enter speichert, Esc bricht ab), Umbenennen, Löschdialog mit Zahlen aus der 409-Antwort und Zielkategorie, neue Kategorie mit Farbwahl per Pfeiltasten und Vorschau.
`/sparziele` nach `Sparziele.dc.html`: Karten mit Stand, schraffierter Prognose, Status und Erklärung; Verteilung per Regler bei zwei Zielen, sonst Felder mit Summenprüfung (`sharesProblem`); gestapelte Säulen der Überträge mit Begründung leerer Monate; Anlegen, Bearbeiten, Archivieren.
Übersicht: Die Budgetbalken nennen jetzt auch den Status (im Rahmen, Warnschwelle, …), mit Warnsymbol bei der Warnschwelle.

**Abnahme Schritt 18**

- [x] Warnschwelle 90 %: Abos & Verträge wird in Tabelle und Übersicht „im Rahmen“ (`e2e/budgets.spec.ts`)
- [x] Empfehlung übernehmen ändert die Budgets ab November, Oktober bleibt (e2e)
- [x] Gesundheit löschen, Buchungen nach Sonstiges: Ausgaben- und Einnahmensummen bleiben gleich (e2e; das Budget der Kategorie wird frei)
- [x] Verteilung 60/40: 187,44 € und 124,96 € für 312,40 € (`e2e/goals.spec.ts`)
- [x] Komponenten-Test der Summenprüfung (`tests/components/goals/shares.test.ts`)
- [x] 1440 und 390 px angesehen, kein seitliches Scrollen
- [ ] Impeccable-Critique: offen

## Schritt 17 (Stand 07.12.2026)

`/buchungen` nach `Buchungen.dc.html`: Säulen „Ausgaben pro Tag“ mit gekapptem Fixkosten-Tag, Anomalie-Hinweis mit „Das war ich“ und „Buchungen prüfen“ (filtert auf markierte), Filter in der URL (Suche nach 300 ms), Summenzeile, Tabelle mit Markierungen, Nachladen per Cursor, Bearbeiten im Dialog, Löschen mit Rückgängig (5 s). Auf dem Handy eine Kartenliste statt der Tabelle.
`/erfassen` nach `Erfassen.dc.html` und `M_Erfassen.dc.html`: Betrag, Kategorie-Chips, Datum, Beschreibung, Wiederholung, Notiz; Panel „Auswirkung auf …“ (lokal, `impactOf`), neue Warnungen aus der Antwort; Beleg per Ziehen oder Klick mit Fortschritt (`capture="environment"`); Vorlagen; Monatserfassung über `/api/transactions/bulk`; auf dem Handy feste Speichern-Leiste.

**Abnahme Schritt 17**

- [x] Ausgabe erfassen, Liste und Übersicht zeigen sie ohne Neuladen (`e2e/transactions.spec.ts`)
- [x] Suche „rewe“ und Filter „Freizeit“ stehen in der URL und überstehen ein Neuladen (e2e)
- [x] Monatserfassung: 4 Zeilen auf einmal; eine fehlerhafte Zeile wird markiert, nichts gespeichert (e2e)
- [x] Beleg-Upload am Handy verknüpft den Beleg mit der Buchung (e2e, mobiles Gerät)
- [x] Ohne Maus: Erfassen per Tastatur (e2e), Enter springt in der Monatserfassung weiter (e2e)
- [x] 1440 und 390 px angesehen, kein seitliches Scrollen
- [x] `pnpm test` (1330), `pnpm e2e` (37), `pnpm lint`, `pnpm typecheck` grün
- [ ] Impeccable-Critique: offen

## Schritt 16 (Stand 07.12.2026)

Übersicht unter `/uebersicht` nach `Main.dc.html` und `M_Uebersicht.dc.html`: Hinweise, Monatsverlauf mit Hauptzahl und Prognose, Kennzahlen mit Sparklines, Ring, Budgetbalken, letzte Buchungen, Sparziel; Handy-Ansicht; Skelett beim Laden; leerer Zustand; Lade-Sequenz nur beim ersten Besuch (Sitzungs-Cookie).

**Abnahme Schritt 16**

- [x] Demo-Nutzer am 12.10.2026: „Noch 331,53 € bis zum Budget“, Prognose 2.236 €, Freizeit 116 % (`e2e/overview.spec.ts`)
- [x] Tageswert per Tastatur im Burn-Chart (e2e), per Maus (angesehen)
- [x] 1440 und 390 px angesehen, kein seitliches Scrollen; Monatswechsel; leerer Zustand mit frischem Nutzer; Handy-Ansicht (e2e)
- [x] `pnpm test` (1326), `pnpm e2e` (23), `pnpm lint`, `pnpm typecheck` grün
- [ ] Impeccable-Critique der Übersicht: offen

## Schritt 15 (Stand 27.11.2026)

Je Aufgabe ein Branch `feature/step-15-…`.

- [x] 0 Design-Skills: Impeccable, frontend-design und Playwright vorhanden; Superdesign nur auf Anforderung. `/impeccable init` hat `PRODUCT.md` angelegt. Das Playwright-MCP braucht Google Chrome; ersatzweise `pnpm shot` mit dem Chromium des Projekts
- [x] 1 Tokens: Look der Startseite für die ganze App (Entscheidung vom 27.11.), `DESIGN.md` neu, Farben als `light-dark()`, Satoshi über `pnpm fonts` (Lizenz erlaubt keine Weitergabe), JetBrains Mono für Beträge
- [x] 2 UI-Bausteine in `src/components/ui/`
- [x] 3 Diagramme in `src/components/charts/`, Geometrie getestet, Signatur: das Budget als Decke, was durchbricht, wird orange
- [x] 4 App-Rahmen: `(auth)` und `(app)`, Weiterleitung ohne Session im Proxy und im Layout, Sidebar und Tab-Leiste, `MotionConfig`
- [x] 5 Datenzugriff: TanStack Query, typisierter Client `src/lib/api/client.ts`, 401 zum Login, 403 zur Bestätigungsseite
- [x] 6 Login-Seiten: `/anmelden`, `/registrieren`, `/email-bestaetigen`, `/passwort-vergessen`, `/passwort-zuruecksetzen`

**Design-Prüfung der Login-Seiten (Impeccable)**

- Audit: Detektor auf Quellen und gerenderten Seiten (fünf Routen, 1440 und 390 px) ohne Funde; keine Konsolenfehler, kein seitliches Scrollen.
- Critique (Design-Review und Detektor getrennt, als zwei Sub-Agenten): 26/40 nach Nielsen. Behoben: Fokus springt zum ersten fehlerhaften Feld, Fehler verschwinden beim Korrigieren, Lade-Buttons behalten Farbe und Fokus und sagen, was passiert, Passwortregeln als verknüpfter Hinweis mit „Es fehlt noch: …“, Passwort anzeigen, Linkfarbe mit Kontrast auch im hellen Design, Wortmarke auf dem Handy oben, Formular-Überschrift als `h1`, „Passwort vergessen?“ nach dem Passwortfeld in der Tab-Reihenfolge, Text der Bestätigungsseite ohne Adresse.
- Polish: 768 px, helles Design, lange Adresse geprüft; unter „Bewegung reduzieren“ auch keine Verzögerungen mehr.
- Offen für den Projektinhaber: nach der Bestätigung direkt anmelden statt erneut einloggen; Zustimmung zu Texten, die es noch nicht gibt.

**Abnahme Schritt 15**

- [x] Registrieren, Mail in Mailpit öffnen, bestätigen und anmelden im Browser: `e2e/auth.spec.ts`, Desktop und Handy
- [x] Navigation wie `Sidebar.dc.html`; bei 390 px Tab-Leiste, kein seitliches Scrollen (angesehen mit `pnpm shot`)
- [x] `/dev/komponenten` zeigt alle Bausteine, nur im Dev-Modus
- [x] Mit „Bewegung reduzieren“ laufen keine Animationen (e2e-Test)
- [x] Tastatur: Komponenten-Tests für `Segmented` und `Dialog`, e2e-Anmeldung nur mit Tastatur, Fadenkreuz des Burn-Charts mit Pfeiltasten
- [x] `pnpm test` (1321), `pnpm e2e` (12), `pnpm lint`, `pnpm typecheck` grün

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


## Schritt 02

**Abnahme**

- [ ] `pnpm db:reset` läuft durch: **nicht geprüft** (siehe Offene Fragen). `pnpm db:seed` läuft durch. Bewusst leer: `Verification` und `RecommendationDismissal` (eine Vorbelegung würde eine Empfehlung aus Schritt 10 verstecken).
- [x] Oktober: 176.847 Cent Ausgaben, 367.000 Cent Einnahmen
- [x] Monatssummen November 2025 bis September 2026 exakt wie in SPEC 4
- [x] Sparziele: 314.000 und 48.000 Cent
- [x] Zwei Seed-Läufe ergeben identische Summen
- [x] `pnpm test` (125 Tests), `pnpm lint`, `pnpm typecheck` grün

## Schritt 03

**Abnahme** (per Integrationstest und live gegen Dev-Server und Mailpit)

- [x] Registrieren schickt eine Bestätigungsmail, sichtbar in Mailpit; vor der Bestätigung kein Login, danach schon
- [x] Passwort-Reset: altes Passwort ungültig, andere Sessions beendet (Integrationstest; live nur bis zur Mail in Mailpit)
- [x] Abmelden beendet die Session, `/api/me` antwortet mit 401
- [x] Nach 5 falschen Passwörtern antwortet der Login mit 429
- [x] Der Demo-Nutzer kann sich anmelden

## Schritt 04

**Abnahme** (per Service- und Endpunkt-Tests)

- [x] Demo-Nutzer, 2026-10: Freizeit `spentCents 23150`, `utilizationPct 116`, `OVER`; Abos & Verträge `WARN` (86 %)
- [x] Warnschwelle 90: Abos & Verträge wird `OK`
- [x] Löschen ohne `moveTo` wird abgelehnt, mit `moveTo` landen alle Buchungen im Ziel, Summen bleiben gleich
- [x] Neues Budget ab November ändert Oktober nicht
- [x] Nutzer B kann Kategorien von A nicht sehen, ändern oder als `moveTo` benutzen

## Schritt 05

**Abnahme** (per Service- und Endpunkt-Tests)

- [x] `GET /api/transactions?month=2026-10`: 22 Buchungen; Summary 367.000 / 176.847 / 190.153 Cent
- [x] Suche „rewe“ und „64,30“ finden „REWE Wocheneinkauf“
- [x] Durchschnitt pro Tag ohne Fixkosten bis zum 12.10.: 5.255 Cent (geändertes Kriterium, siehe `DECISIONS.md`)
- [x] Bulk mit fehlerhaftem Eintrag speichert nichts und meldet den Index
- [x] Ausgabe auf Einnahmenkategorie wird mit 400 abgelehnt

## Schritt 06

**Abnahme** (per Job- und Endpunkt-Tests)

- [x] Regel am 31., monatlich: 31.01., 28.02. (29.02. im Schaltjahr), 31.03., 30.04.
- [x] Zwei parallele Aufrufe von `/api/cron/recurring` erzeugen keine Dopplungen
- [x] Ohne gültigen `CRON_SECRET` antwortet der Cron-Endpunkt mit 401
- [x] Demo-Nutzer: Der Job am 01.11.2026 erzeugt genau die sechs Buchungen vom 1.
- [x] Vorlage anwenden erzeugt eine Buchung von heute und erhöht `useCount`


## Schritt 07

**Abnahme** (Endpunkt-Tests gegen den echten Speicher)

- [x] JPG hochladen und über die signierte URL abrufen. Geprüft per `fetch` (Status 200, `image/jpeg`, lesbares Bild), nicht im Browser
- [x] Umbenannte `.exe` mit Endung `.jpg` wird abgelehnt
- [x] Foto mit GPS-Daten ist danach ohne EXIF gespeichert (JPG, PNG, WebP)
- [x] Nutzer B bekommt für den Beleg von A ein 404, auch für die URL
- [x] Buchungsliste zeigt `hasReceipt: true`

Außerdem: `/api/health` prüft jetzt auch den Speicher, wie in `API.md`.

## Schritt 08

**Abnahme** (per Service-Tests mit fester Systemzeit 12.10.2026)

- [x] `totals`: 367.000 / 176.847 / 210.000 / 33.153 Cent, Auslastung 84 %
- [x] `burn.cumulative[0] = 108898`, `burn.cumulative[11] = 176847`
- [x] `burn.projectedEndCents = 223.587` bei 2.460 Cent pro Tag; `projectedOverCents = 13.587`
- [x] September gegenüber August: Freizeit +18 %, Sonstiges −35 %
- [x] Wochentag- und Tageswerte für September summieren sich zu den variablen Ausgaben (64.973 Cent)

Antwortzeit: Median 33 ms, Kaltstart 185 ms (siehe `DECISIONS.md`).

## Schritt 09

**Abnahme** (per Domain-, Job- und Endpunkt-Tests)

- [x] September 2026 mit 312,40 € und 70/30 ergibt 218,68 € und 93,72 €
- [x] Ein zweiter Lauf ändert nichts; auch zwei parallele Läufe schließen nur einmal ab
- [x] Budget überschritten: Übertrag 0, Grund `OVER_BUDGET` (wie Juli 2026)
- [x] Ein erreichtes Ziel bekommt nichts mehr, die Summe wird trotzdem vollständig verteilt
- [x] Anteile, die nicht 100 ergeben, werden mit 400 abgelehnt
- [x] Nutzer B kann Ziele von A nicht sehen, ändern, archivieren oder verteilen

## Schritt 10

**Abnahme** (Seed-Daten, 12.10.2026)

- [x] 12 Einträge von November 2026 bis Oktober 2027, Spanne mindestens ± 5 %
- [x] Notgroschen: Status `TIGHT`; nicht bis Juni 2027 erreicht. **Abweichung:** `projectedReachMonth` ist `null` statt Oktober 2027 (siehe Offene Fragen)
- [x] Empfehlungen: Freizeit auf 240 € erhöhen, Sonstiges senken; Ausgleich 40 €, Monatsbudget bleibt gleich
- [x] Nach `dismiss` erscheint Freizeit 3 Monate lang nicht mehr
- [x] Jede Prognose-Antwort enthält den Disclaimer
- [x] Nutzer B sieht keine Prognose von A und kann Empfehlungen von A weder übernehmen noch ignorieren

## Schritt 11

**Abnahme** (Oktober in zeitlicher Reihenfolge eingespielt, Systemzeit 12.10.2026)

- [x] Mit „Aldi Süd“ entsteht genau ein `ANOMALY`-Alert (4 Buchungen, 28.960 Cent); „REWE Wocheneinkauf“ erweitert ihn auf 5 Buchungen und 35.390 Cent
- [x] `BUDGET_EXCEEDED` für Freizeit, `BUDGET_THRESHOLD` für Abos & Verträge
- [x] Eine weitere Ausgabe in Freizeit erzeugt keinen zweiten `BUDGET_EXCEEDED`, auch nicht bei gleichzeitigen Buchungen
- [x] Mit `anomalyEnabled = false` entstehen keine Anomalie-Alerts
- [x] Es werden keine Mails verschickt
- [x] Nutzer B kann Warnungen von A nicht sehen und nicht bestätigen

## Schritt 12

**Abnahme** (Seed-Daten, 12.10.2026)

- [ ] CSV öffnet sich in Excel ohne Importdialog: **nicht in Excel geprüft**. BOM, Semikolon, Dezimalkomma, CRLF und Umlaute sind per Test abgesichert
- [x] PDF mit 12 Monaten (Oktober 2025 bis September 2026, Oktober 2025 „keine Daten“) und Prognose; Seiten 1 bis 4 angesehen
- [x] „=SUMME(A1)“ erscheint in der CSV als Text
- [x] Ohne Login: 401
- [x] Nach 10 Exporten pro Stunde antwortet der Endpunkt mit 429, nur für diesen Nutzer

## Schritt 13

**Abnahme** (Endpunkt-Tests gegen Datenbank und Speicher)

- [x] Nach dem Löschen des Demo-Nutzers kommt seine ID in keiner Spalte irgendeiner Tabelle mehr vor, im Bucket liegt nichts mehr unter seinem Präfix
- [x] Löschen ohne Bestätigungswort oder Passwort: 400, mit falschem Passwort: 401
- [x] JSON-Export enthält alle 22 Oktober-Buchungen und keine Felder `password`, `token`, `secret`
- [x] Theme und `showHelp` werden gespeichert und von `/api/me` zurückgegeben
- [x] Passwortänderung beendet alle anderen Sessions

## Schritt 14 (fertig, freigegeben am 27.11.2026)

Gearbeitet wird auf `develop`, jede Aufgabe auf einem eigenen Branch, zusammengeführt mit `--no-ff`. `master` steht noch auf Schritt 08.

**Fertig**

- [x] 1 Sicherheits-Header und CSP mit Nonce (`src/proxy.ts`, `next.config.ts`), geprüft gegen den Produktions-Build
- [x] 2 CSRF: eigener Origin Pflicht für ändernde Anfragen
- [x] 3 Rate Limits je Nutzer und je Adresse (`src/server/rate-limits.ts`)
- [x] 4 Mandantentrennung: `tests/app/api/tenant-isolation.test.ts` deckt alle Methoden aller Routen ab (seit Aufgabe 8 auch die Auffang-Route für unbekannte Pfade). Geprüft: Eine Route ohne Eintrag und ein entfernter `userId`-Filter lassen den Test fehlschlagen
- [x] 7 Strukturiertes Logging (`src/server/log.ts`, `src/server/request-log.ts`): pino, Request-ID je API-Anfrage, rekursive Schwärzung, Better Auth über denselben Logger, alle `console.error` ersetzt (außer `check-env.ts`, siehe `DECISIONS.md`). `tests/server/log.test.ts` prüft auch, dass jede Route eine Request-ID zurückgibt. Auszug aus dem Produktions-Build, Buchung über 47,11 € mit Beschreibung und Notiz angelegt und gelöscht:

  ```
  {"level":"info","requestId":"098b8097-…","method":"POST","path":"/api/transactions","status":201,"durationMs":377,"msg":"request"}
  {"level":"info","requestId":"742e136d-…","method":"DELETE","path":"/api/transactions/cmwz40hgv0000b4jmd2awtwst","status":200,"durationMs":20,"msg":"request"}
  ```
- [x] 8 Fehler 500 im Standardformat ohne Stacktrace: `tests/app/api/errors.test.ts` läuft mit `NODE_ENV=production` über jede Route mit Session-Prüfung, die drei Cron-Endpunkte und die Anmeldung und prüft die genaue Antwort. Unbekannte Pfade unter `/api` antworten mit 404 im API-Format (auch im Produktions-Build geprüft). Offen und bewusst so: 405 bei falscher Methode kommt von Next.js ohne Inhalt (siehe `DECISIONS.md`)
- [x] 6 Performance: `pnpm bench` (`scripts/bench.ts`), alle 24 Lese-Abfragen mit p95 unter 200 ms, im Prozess und über HTTP gegen den Produktions-Build. Gefunden und behoben: Wiederkehrende Termine wurden ab dem Start der Regel gezählt (Prognose 223 → 59 ms). `EXPLAIN` fand zwei fehlende Indizes, ergänzt per Migration. Details in `docs/PERFORMANCE.md`
- [x] 9 Dokumentation: API-Vertrag in `src/lib/api/` mit Anfrage- und Antwort-Schemas für alle 55 Operationen, `docs/openapi.yaml` per `pnpm openapi`, Vertragstest mit 85 Aufrufen gegen die Seed-Daten. `README.md` mit Betrieb, Umgebungsvariablen, Proxy, drei Cron-Einträgen, Logs und Backup; `API.md` an den Stand angepasst
- [x] 5 Abhängigkeiten: `pnpm audit` ohne hohe oder kritische Funde (`effect` angehoben; ein mittlerer Fund in `minimatch` über ESLint bleibt, nur Entwicklung). Alle Versionen in `package.json` fest, ohne `^` oder `~`
- [x] 10 `docs/ABNAHME.md`: alle User Stories aus SPEC 2 und die weiteren Ziele, je mit Endpunkt und Tests. `tests/docs/abnahme.test.ts` prüft, dass jeder genannte Test existiert und jede User Story einen Haken hat

**Abnahme Schritt 14**

- [x] Alle Tests grün (1277), `pnpm audit` ohne hohe Funde, `pnpm typecheck` und `pnpm lint` grün
- [x] Der Mandantentrennungs-Test deckt jede Route mit ID ab
- [x] `docs/ABNAHME.md` hat für jede User Story einen Haken mit Verweis auf einen Test
- [x] Ein Log-Auszug eines Buchungsaufrufs enthält keinen Betrag und keine Beschreibung (oben bei Aufgabe 7)

Was erst mit dem Frontend geprüft werden kann, steht in `ABNAHME.md` unter „Offen“: Navigation, Glossar, helles Design, Ladezeit der Seiten.
