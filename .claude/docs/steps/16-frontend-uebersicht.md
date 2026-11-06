# Schritt 16: Übersicht

**Ziel:** Die Startseite nach `Main.dc.html` mit echten Daten und der Lade-Sequenz aus `DESIGN.md`.

**Lies zuerst:** `docs/mockup/Main.dc.html`, `docs/mockup/M_Uebersicht.dc.html`, `docs/DESIGN.md` (Animationstabelle), `docs/API.md` (`GET /api/dashboard`).

## Aufgaben

1. Seite `/` lädt `GET /api/dashboard?month=`. Der Monat steht in der URL (`?monat=2026-10`). Die Pfeile im Kopf wechseln den Monat; Tastenkürzel gibt es nicht.
2. **Aufbau wie im Mockup:**
   - Kopf mit Monat und Aktionen
   - Hinweisleiste aus `alerts` (Überschreitung, Schwelle)
   - **Monatsverlauf** (`BurnChart`) mit dem Satz „Noch X bis zum Budget.“ und der Prognose-Zeile. Bei Überschreitung lautet er „X über Budget.“
   - Kennzahlen Einnahmen, Ausgaben und Saldo mit Veränderung und Sparkline
   - Ringdiagramm „Wohin das Geld geht“ mit Legende
   - Budgetbalken je Kategorie (`BulletBar`)
   - Letzte Buchungen
   - Sparziel mit Ring
3. **Lade-Sequenz** genau nach der Tabelle in `DESIGN.md`. Die Hauptzahl zählt hoch. Beim erneuten Besuch in derselben Sitzung und beim Monatswechsel wird die Sequenz nicht wiederholt; stattdessen gleiten die Werte auf die neuen Zahlen.
4. **Mobil unter 768 px** nach `M_Uebersicht.dc.html`: Hero-Zahl, kompakter Verlauf, Warnung als Zeile, vier wichtigste Kategorien, Sparziel und letzte Buchungen.
5. **Ladezustand:** Skelett-Flächen in der Form der Inhalte, kein Spinner über der ganzen Seite.
6. **Leerer Zustand** für neue Nutzer ohne Buchungen: „Noch keine Buchungen in diesem Monat.“ mit dem Button „Erste Buchung erfassen“. Ohne Budget: Hinweis „Lege Budgets fest, um zu sehen, wie viel dir bleibt.“ mit Link zu `/budgets`.

## Akzeptanzkriterien

- [ ] Mit dem Demo-Nutzer und fester Zeit (12.10.2026) zeigt die Seite dieselben Zahlen wie das Mockup: 331,53 € übrig, Prognose etwa 2.236 €, Freizeit 116 %.
- [ ] Hover und Tastatur (Pfeiltasten im fokussierten Diagramm) zeigen den Tageswert im Tooltip.
- [ ] Die Seite ist bei 390, 768, 1280 und 1440 px Breite sauber und ohne Überlappungen.
- [ ] Ein Screenshot-Vergleich mit dem Mockup (Playwright, 1440 px) zeigt gleiche Anordnung, Farben und Schrift.

## Tests

- Playwright: Seite lädt, Zahlen stimmen, Monatswechsel, leerer Zustand mit einem frischen Nutzer, Mobilansicht.

## Design-Prüfung (vor dem Abhaken)

Nach CLAUDE.md, Abschnitt „Design-Skills“:

1. Jede neue Seite bei 1440 und 390 px ansehen (Playwright-MCP) und mit dem Mockup vergleichen.
2. Für jede neue Seite `/impeccable critique` und `/impeccable audit` ausführen und die Funde beheben, soweit sie nicht gegen Mockup oder DESIGN.md verstoßen.
3. Danach `/impeccable polish`.
4. Ergebnis kurz in PROGRESS.md notieren.
