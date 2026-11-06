# Schritt 08: Übersicht und Auswertung

**Ziel:** Alle Zahlen für die Übersicht (US-03, US-04) und die Auswertung (US-39), jeweils mit einem Aufruf pro Ansicht.

**Lies zuerst:** `docs/SPEC.md` 3.1 bis 3.3, `docs/API.md` Abschnitt „Übersicht und Auswertung“ inklusive der Beispielantwort.

## Aufgaben

1. Reine Funktionen in `src/server/domain/analytics.ts`, ohne Datenbankzugriff:
   - `monthTotals(transactions, budgets)`
   - `cumulativeByDay(transactions, month, today)`
   - `planLine(fixCents, budgetCents, days)`
   - `projectMonthEnd({ cumulativeToday, openFixCents, remainingDays, dailyPaceCents })`
   - `dailyPace(variableExpensesLast3Months)`
   - `weekdayAverages(dailyValues, month)`
   - `categoryChange(current, previous)`
   - `sparkline(values)`: nur Durchreichen der Monatswerte, keine Glättung
2. `src/server/services/dashboard.ts` sammelt die Daten mit möglichst wenigen Abfragen: Gruppierung nach Kategorie und Tag in SQL bzw. mit Prisma `groupBy`, nicht alle Buchungen in den Speicher laden. Für den laufenden Monat ist `today` das aktuelle Datum, für vergangene Monate der letzte Tag des Monats.
3. `GET /api/dashboard?month=` liefert genau die Struktur aus API.md:
   - `deltas` gegenüber dem Vormonat in Prozent mit einer Nachkommastelle
   - `sparklines` über 12 Monate
   - `recent`: die 6 neuesten Buchungen
   - `goal`: das Sparziel mit dem höchsten Anteil
   - `alerts`: offene Alerts; bis Schritt 11 ein leeres Array
4. Die Auswertungs-Endpunkte aus API.md bauen. `/api/analytics/months?count=24` liefert nur Monate ab dem ersten Monat mit Daten, dazu `requestedCount` und `availableCount`. Damit kann das Frontend den Hinweis „noch nicht genug Daten“ zeigen.
5. Den laufenden Monat kennzeichnen (`isCurrent: true`) und bei ihm keinen Übertrag ausweisen.
6. Antwortzeit: `/api/dashboard` liegt für den Demo-Nutzer lokal unter 150 ms. Fehlende Indizes ergänzen; die Messung in DECISIONS.md notieren.

## Akzeptanzkriterien (mit Seed-Daten, `today = 2026-10-12`)

- [ ] `totals`: 367.000 / 176.847 / 210.000 / 33.153 Cent, Auslastung 84 %.
- [ ] `burn.cumulative[0] = 108898`, `burn.cumulative[11] = 176847`.
- [ ] `burn.projectedEndCents ≈ 223.587` (bei einem Tagestempo von 2.460 Cent); `projectedOverCents ≈ 13.587`.
- [ ] Kategorie-Veränderung September gegenüber August: Freizeit +18 %, Sonstiges −35 % (Seed so erzeugen, dass das stimmt).
- [ ] Wochentag-Durchschnitte und Tageswerte für September summieren sich zu den variablen Ausgaben des Monats.

## Tests

- Unit-Tests für jede Funktion in `analytics.ts` mit kleinen, von Hand gerechneten Beispielen.
- Ein Snapshot-Test der Dashboard-Antwort für den Demo-Nutzer mit fester Systemzeit (`vi.setSystemTime`).
