# Plan: Frontend fertigstellen (Schritte 16 bis 21 und Startseite)

Spec: `.claude/docs/SPEC.md`, Schritt-Beschreibungen in `.claude/docs/steps/16-…` bis `21-…`, Projektregeln in `.claude/CLAUDE.md`.

## Global Constraints

- **Rangfolge:** Mockups in `.claude/docs/mockup/` (Format in `mockup/README.md`) und `.claude/docs/DESIGN.md` haben Vorrang. Seitenaufbau, Texte und Diagrammformen aus den Mockups; Farben, Schrift, Ecken und Signatur aus `DESIGN.md` (Entscheidung vom 27.11.2026: Look der Startseite für die ganze App). Nie eigene Farben: nur die Tokens (`bg-panel`, `text-text-2`, `text-over` …). Mint `--primary` ist eine Flächenfarbe; Linktext nutzt `text-ok`.
- **Routen:** Übersicht unter `/uebersicht` (nicht `/`), Startseite auf `/`. Weitere App-Routen: `/buchungen`, `/erfassen`, `/budgets`, `/auswertung`, `/prognose`, `/sparziele`, `/konto`. Platzhalter-Seiten bestehen unter `src/app/(app)/<route>/page.tsx` und werden ersetzt.
- **Bausteine wiederverwenden, nicht neu bauen:** `src/components/ui/` (Button mit `loading`/`loadingLabel`, Field/Input/Select/Textarea mit `error`/`hint`/`aside`/`invalid` und `focusFirstInvalid`, MoneyInput, Segmented, Switch, Range, Board/Cell, StatusLabel, Money, CategorySwatch, Dialog, Toast via `useToast`), `src/components/charts/` (BurnChart, ColumnChart, BulletBar, Ring, HeatGrid, Sparkline, FanChart, ChartFigure/LegendKey), Overview-Muster in `src/components/overview/` (Board-Zeilen mit `gap-px bg-line`, `CountUp`, Intro-Cookie `useMarkIntroSeen` + `introCookie`).
- **Daten:** Server-Komponente lädt die ersten Daten direkt über den Service (`src/server/services/*`) und übergibt sie an eine Client-Komponente; im Client TanStack Query mit `request<T>()` aus `src/lib/api/client.ts` und den dort exportierten Typen. Request-Schemas aus `src/lib/api/*.ts` (nichts doppelt schreiben). Fehler als deutsche Meldung (`messageOf`), Toast für Bestätigungen.
- **Zeit:** „heute“ immer über `currentTime()` aus `src/lib/clock.ts` (nie `new Date()` in Fachlogik). Monate als `YYYY-MM`, Datumshelfer nur aus `src/lib/dates.ts`, Beträge in Cent, Anzeige mit `formatEUR`/`formatShortEUR`/`Money`.
- **Qualität je Seite:** funktioniert bei 390, 768, 1280 und 1440 px ohne waagrechtes Scrollen und per Tastatur; jedes Diagramm mit `aria-label` und Tabellenansicht; `prefers-reduced-motion` respektiert; Status nie nur über Farbe. Lade-Zustände als Skelett, leere Zustände mit Handlungsaufforderung, Fehlerzustände.
- **Animationen** nach der Tabelle in `DESIGN.md`, Lade-Sequenz nur beim ersten Besuch je Sitzung (Cookie-Muster wie in der Übersicht), Monatswechsel gleiten statt neu aufbauen.
- **Tests:** Vitest für reine Logik und Komponenten (`tests/components/...`, `// @vitest-environment jsdom`), Playwright-E2E in `e2e/*.spec.ts` gegen die Seed-Daten mit fester Zeit 12.10.2026 (ist im e2e-Server über `APP_FIXED_TIME` gesetzt). Demo-Nutzer `demo@expenses.local` / `Demo-Passwort-2026`.
- **Fertig heißt:** `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm e2e` grün. Vor `pnpm e2e` darf kein `pnpm dev` laufen (Next erlaubt nur einen Dev-Server je Projekt). Eigene Server mit `timeout` starten und danach beenden.
- **Ansehen:** jede neue Seite mit `MSYS_NO_PATHCONV=1 pnpm shot <pfad> --login --widths 1440,768,390` (Dev-Server auf Port 3000 muss laufen; Bilder unter `screenshots/`) ansehen und mit dem Mockup vergleichen; Detektor: `sh .claude/skills/impeccable/scripts/impeccable detect --json "http://localhost:3000/<pfad>" --viewport 390x844` (Seite braucht Login: dann Quellen scannen `... detect --json src/components/<bereich>`). Funde beheben, soweit sie nicht gegen Mockup oder DESIGN.md verstoßen.
- **Git:** auf einem eigenen Branch `feature/step-NN-<thema>` ab dem aktuellen `develop` arbeiten (die Controller-Anweisung nennt den Branch), Commits auf Englisch, Texte für Nutzer auf Deutsch in einfacher Sprache. Nicht mergen, nicht pushen. Keine Attributionszeilen in Commit-Nachrichten.
- **Doku:** Entscheidungen, die über Spec/Mockup hinausgehen, als Zeile in `.claude/docs/DECISIONS.md` (Tabellenformat der Datei); Fortschritt des Schritts in `.claude/docs/PROGRESS.md` (Tabelle oben und ein Abschnitt „Schritt NN“ mit Abnahme-Haken wie bei Schritt 15).
- **Backend nur ändern, wenn nötig:** API-Änderungen brauchen Anpassung von `src/lib/api/*`, `pnpm openapi` und bestehen den Vertragstest.

## Task 1: Schritt 16 Übersicht abschließen

Branch: `feature/step-16-overview` (existiert, enthält den ersten Entwurf `src/components/overview/Overview.tsx`, `motion.tsx`, `src/app/(app)/uebersicht/page.tsx` + `loading.tsx`, erweiterte `BurnChart`/`BulletBar`). Lies `.claude/docs/steps/16-frontend-uebersicht.md` vollständig und prüfe den Entwurf gegen jedes Akzeptanzkriterium:

- Mit Demo-Nutzer und fester Zeit 12.10.2026: „Noch 331,53 € bis zum Budget“, Prognose „etwa 2.236 €“, Freizeit 116 %.
- Tooltip per Hover und Pfeiltasten im Burn-Chart.
- Sauber bei 390, 768, 1280, 1440 px; Vergleich mit `Main.dc.html` (1440) und `M_Uebersicht.dc.html` (390).
- Leerer Zustand für frischen Nutzer, Ohne-Budget-Hinweis, Monatswechsel über Pfeile (URL `?monat=`), Skelett beim Laden, Lade-Sequenz nur beim ersten Besuch.
- Playwright-Tests in `e2e/overview.spec.ts`: Seite lädt, Zahlen stimmen, Monatswechsel, leerer Zustand mit frischem Nutzer (über `createVerifiedSession`-ähnlichen Weg: registrieren per API + Mailpit-Link wie in `e2e/auth.spec.ts`), Mobilansicht.

Bekannte Abweichung (bereits entschieden, in DECISIONS.md eintragen): Monatswahl auf dem Handy über dieselben Pfeile statt eines „Monat wählen“-Knopfs.

## Task 2: Öffentliche Startseite auf `/`

Branch: `feature/landing-page`. Vorlage `.claude/docs/mockup/landing-3d.html` (vollständig lesen) und Bauanleitung `.claude/docs/mockup/PROMPT-landing-3d.md`, mit der Entscheidung aus `DECISIONS.md` (27.11.2026): **keine Bewegung** – die 3D-Szene des Oktobers steht als festes Bild im Hintergrund (Endzustand, Kamerablick bei Scroll-Position 0), kein Einstieg, keine Scroll-Kamera, kein Puls, kein Staub-Drift, keine Reveals, kein Lenis, keine Balken-Animation.

- Route `/` ersetzt `src/app/page.tsx`; angemeldete Nutzer werden zu `/uebersicht` weitergeleitet.
- Texte, Abschnitte, Farben (`--c-*`/`--c3-*` lokal unter `.landing`, passend zu den App-Tokens), Satoshi und JetBrains Mono aus der App (`--font-satoshi`, `--font-jetbrains` sind global vorhanden – keine zweite Schrifteinbindung, kein Fontshare-CDN).
- three.js als Abhängigkeit mit fester Version (`pnpm add --save-exact three@0.160.1` oder die neueste 0.160.x; `@types/three` passend), Szene als Client-Komponente per `next/dynamic` mit `ssr: false`, einmal gerendert (kein Animations-Loop; bei Resize neu rendern), alles beim Unmount aufräumen, ohne WebGL einfach weglassen. CSP: keine Inline-Styles/Skripte, kein CDN.
- „Anmelden“ führt zu `/anmelden`, „Konto erstellen“ und das Formular am Ende zu `/registrieren` (kein eigener Login-Dialog nötig; Formular darf auf `/registrieren` verlinken statt selbst zu registrieren – als Entscheidung eintragen).
- 390 px ohne waagrechtes Scrollen, Tastatur, Fokus sichtbar. Playwright-Test `e2e/landing.spec.ts`: Startseite lädt, Links führen zu Anmelden/Registrieren, angemeldeter Demo-Nutzer landet auf `/uebersicht`.

## Task 3: Schritt 17 Buchungen und Erfassen

Branch: `feature/step-17-transactions`. Lies `.claude/docs/steps/17-frontend-buchungen-und-erfassen.md` vollständig und setze es um (Mockups `Buchungen.dc.html`, `Erfassen.dc.html`, `M_Erfassen.dc.html`). Akzeptanzkriterien und Tests der Schritt-Datei gelten.

## Task 4: Schritt 18 Budgets und Sparziele

Branch: `feature/step-18-budgets-goals`. Lies `.claude/docs/steps/18-frontend-budgets-und-sparziele.md` vollständig und setze es um (Mockups `Budgets.dc.html`, `Sparziele.dc.html`). Akzeptanzkriterien und Tests der Schritt-Datei gelten.

## Task 5: Schritt 19 Auswertung, Prognose und Export

Branch: `feature/step-19-analysis-forecast`. Lies `.claude/docs/steps/19-frontend-auswertung-und-prognose.md` vollständig und setze es um (Mockups `Auswertung.dc.html`, `Prognose.dc.html`). Die Übersicht verlinkt „Exportieren“ auf `/prognose#export`. Akzeptanzkriterien und Tests der Schritt-Datei gelten.

## Task 6: Schritt 20 Konto, helles Design und Erklärungen

Branch: `feature/step-20-account-help`. Lies `.claude/docs/steps/20-frontend-konto-und-hilfe.md` vollständig und setze es um (Mockup `Konto.dc.html`). Das helle Design existiert bereits über Tokens und das Cookie `theme` (siehe `src/lib/theme.ts`, `src/components/shell/ThemeSync.tsx`); beim Speichern der Einstellung das Cookie sofort aktualisieren. Akzeptanzkriterien und Tests der Schritt-Datei gelten.

## Task 7: Schritt 21 Gesamtabnahme

Branch: `feature/step-21-acceptance`. Lies `.claude/docs/steps/21-gesamtabnahme.md` vollständig und führe es aus: alle Kriterien prüfen, fehlende Tests ergänzen, Ergebnisse in `.claude/docs/ABNAHME.md` (Abschnitt Frontend) und `PROGRESS.md` festhalten. Was ohne Projektinhaber nicht entschieden werden kann (Rechtstexte, Excel-Prüfung, `pnpm db:reset`), als offen notieren.
