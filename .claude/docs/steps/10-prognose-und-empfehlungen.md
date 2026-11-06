# Schritt 10: Prognose und Empfehlungen

**Ziel:** Erwartete Ausgaben für 3, 6 oder 12 Monate, die Entwicklung der Sparziele und Vorschläge für Budgets.

**Lies zuerst:** `docs/SPEC.md` 3.5 und 3.6, `docs/API.md` Abschnitt „Prognose, Empfehlungen …“.

## Aufgaben

1. `src/server/domain/forecast.ts`, nur reine Funktionen:
   - `weightedAverage(values, weights)`
   - `stdDev(values)`
   - `expectedFix(rules, month)`: nutzt `occurrences` aus Schritt 06
   - `forecastMonths({ history, rules, budgets, months })` → `[{ month, expectedCents, lowCents, highCents, budgetCents, over, rolloverCents }]`
   - `projectGoals(goals, forecastMonths)` → je Ziel die erwarteten Stände pro Monat, den Stand am Zieldatum und den Monat, in dem es erreicht wird
   - `goalStatus`:
     - `ON_TRACK`: Ziel bis zum Zieldatum erreicht
     - `TIGHT`: mindestens 80 % zum Zieldatum
     - `LATE`: weniger als 80 %
2. `GET /api/forecast?months=3|6|12` nach API.md, mit `disclaimer`. Andere Werte für `months` → 400.
3. Die Felder in `GET /api/goals` und `GET /api/dashboard` (`projectedReachMonth`) jetzt befüllen.
4. `src/server/domain/recommendations.ts` nach SPEC 3.6:
   - Erhöhen, Senken und Ausgleichen; jede Empfehlung mit `reason` auf Deutsch.
   - Netto-Wirkung auf das Monatsbudget ausweisen.
   - Kategorien mit aktivem Eintrag in `RecommendationDismissal` (bis-Monat noch nicht erreicht) auslassen.
   - Weniger als 3 abgeschlossene Monate Historie → leere Liste und `reason: "Für Empfehlungen braucht es mindestens 3 abgeschlossene Monate."`.
5. `POST /api/recommendations/apply` setzt die neuen Budgets ab dem nächsten Monat. Dafür wird der Service aus Schritt 04 verwendet, nicht dupliziert. `POST /api/recommendations/dismiss` legt einen Eintrag für 3 Monate an.

## Akzeptanzkriterien (Seed-Daten, `today = 2026-10-12`)

- [ ] Die Prognose über 12 Monate liefert 12 Einträge von November 2026 bis Oktober 2027; Spanne mindestens ± 5 %.
- [ ] Für den Notgroschen ist der Status `LATE` oder `TIGHT`, und der Monat des Erreichens liegt nach Juni 2027 (Größenordnung wie im Mockup: Oktober 2027).
- [ ] Die Empfehlungen enthalten Freizeit erhöhen (überschritten in mindestens 3 von 6 Monaten) und Sonstiges senken. Bei einem Ausgleich von 40 € bleibt das Monatsbudget gleich.
- [ ] Nach `dismiss` für Freizeit erscheint Freizeit nicht mehr in den Empfehlungen.
- [ ] Jede Prognose-Antwort enthält den Disclaimer.

## Tests

- Unit-Tests mit kleinen Hand-Beispielen für den gewichteten Durchschnitt, die Spanne, jährliche Fixkosten (nur im Fälligkeitsmonat) und die Rundung auf 10 €.
- Ein Szenario-Test über die Seed-Daten mit fester Systemzeit.
- Den Seed bei Bedarf so anpassen, dass Freizeit in genau 3 der letzten 6 Monate über Budget lag und Sonstiges im Schnitt bei etwa 55 % liegt, wie im Mockup.
