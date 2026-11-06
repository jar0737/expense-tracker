# Schritt 21: Gesamtabnahme

**Ziel:** Die App ist barrierearm, schnell (QA-01), auf allen Zielbrowsern lauffähig und gegen das Mockup und die User Stories geprüft.

**Lies zuerst:** `docs/SPEC.md` Abschnitt 2, `docs/ABNAHME.md` aus Schritt 14.

## Aufgaben

1. **Barrierefreiheit:**
   - `@axe-core/playwright` auf jeder Seite in beiden Themes, ohne Verstöße der Stufen „serious“ und „critical“
   - Einmal komplett mit der Tastatur durch: Erfassen, Budgets ändern, Export
2. **Performance (QA-01):**
   - Produktions-Build lokal starten und Lighthouse (mobil, gedrosselt) für `/` und `/erfassen` laufen lassen. Ziel: Largest Contentful Paint unter 2 Sekunden, Bundle der Startseite unter 200 kB (gzip, ohne Schriften).
   - Bei Bedarf: Diagramme per dynamischem Import laden, Server Components für statische Teile, Datenabruf parallelisieren.
3. **Browser:** Playwright-Projekte für Chromium, Firefox und WebKit (Safari), dazu mobil Pixel und iPhone. Alle End-to-End-Tests laufen in allen Projekten.
4. **Bewegung:**
   - Ein Test mit `reducedMotion: 'reduce'` prüft, dass keine Animation läuft.
   - Die Lade-Sequenz der Übersicht dauert insgesamt höchstens 1,6 Sekunden.
5. **Abgleich mit dem Mockup:** Screenshots aller Seiten bei 1440 und 390 px neben die Mockups legen und Abweichungen in Layout, Text, Farbe und Diagrammform beheben oder in DECISIONS.md begründen.
6. **Abnahme-Checkliste:** `docs/ABNAHME.md` um Frontend-Spalten ergänzen (Seite, E2E-Test). Jede User Story bekommt einen Haken.
7. **Betrieb:** Kurze Anleitung in der README für ein Deployment, zum Beispiel Docker-Image mit Postgres und S3 bei einem Anbieter in der EU. Dazu die Cron-Einträge und Hinweise zu Backup und Datenschutz.

## Akzeptanzkriterien

- [ ] `pnpm test` und `pnpm e2e` sind in allen Browser-Projekten grün.
- [ ] Die Lighthouse-Werte stehen in `docs/PERFORMANCE.md`, und das Ziel von QA-01 ist erreicht.
- [ ] axe meldet auf keiner Seite schwere Verstöße.
- [ ] `docs/ABNAHME.md` ist vollständig abgehakt.
