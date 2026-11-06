# Schritt 09: Monatsabschluss und Sparziele

**Ziel:** Ungenutztes Budget fließt am Monatsende automatisch in die Sparziele (Ziel aus der Doku, US-27).

**Lies zuerst:** `docs/SPEC.md` 3.4, `docs/API.md` Abschnitt „Sparziele“, `docs/DATA_MODEL.md` (SavingsGoal, SavingsTransfer, MonthClose).

## Aufgaben

1. `src/server/domain/rollover.ts`:
   - `computeRollover(budgetCents, expenseCents)`
   - `distribute(rolloverCents, goals)` nach SPEC 3.4: Anteile, Rundungsrest an das Ziel mit dem höchsten Anteil, erreichte Ziele überspringen und deren Anteil anteilig verteilen. Die Summe der Teilbeträge ist immer genau `rolloverCents`.
2. `src/server/jobs/month-close.ts`:
   - `closeMonth(userId, month)` legt `MonthClose` und die Transfers in einer Datenbanktransaktion an. Gibt es den Abschluss schon (Unique-Index), passiert nichts.
   - `closeDueMonths(now)` geht alle Nutzer durch und schließt jeden abgeschlossenen Monat ohne `MonthClose` ab, auch mehrere nachgeholte Monate in der richtigen Reihenfolge.
   - Vorher werden fällige wiederkehrende Buchungen des Monats erzeugt, damit die Summen vollständig sind.
3. Auslösen über `POST /api/cron/month-close` (Cron täglich 03:15) und zusätzlich beim Laden des Dashboards für den angemeldeten Nutzer.
4. **Sparziele:**
   - CRUD. Der aktuelle Stand ist die Summe der Transfers; ein Startbetrag wird als Transfer mit `source START` gespeichert.
   - Beim Anlegen eines Ziels werden die Anteile neu verteilt: das neue Ziel bekommt 100 / Anzahl, die übrigen werden proportional gekürzt. Der Nutzer passt das danach mit `PUT /api/goals/shares` an.
   - Archivieren verteilt den Anteil des Ziels proportional auf die übrigen.
   - `PUT /api/goals/shares` prüft, dass die Summe genau 100 ergibt und nur aktive Ziele enthält.
5. `GET /api/goals` liefert je Ziel:
   - `currentCents`, `pct`
   - `projectedAtTargetDateCents` und `projectedReachMonth`. Diese beiden kommen erst in Schritt 10; bis dahin `null`, aber die Felder sind schon da.
   - `status`, ebenfalls ab Schritt 10
6. `GET /api/goals/transfers?months=6`: Überträge je Monat und Ziel, inklusive Monaten mit 0 und dem Grund (`OVER_BUDGET`, wenn das Budget überschritten wurde).

## Akzeptanzkriterien

- [ ] Ein Abschluss von September 2026 mit 312,40 € Übertrag und 70/30-Verteilung ergibt 218,68 € und 93,72 €.
- [ ] Ein zweiter Lauf für denselben Monat ändert nichts.
- [ ] Juli 2026 (Ausgaben 2.187 €) ergibt einen Übertrag von 0 mit dem Grund `OVER_BUDGET`.
- [ ] Ein Ziel, das seinen Zielbetrag erreicht hat, bekommt nichts mehr; die Summe wird trotzdem vollständig verteilt.
- [ ] Anteile, die nicht 100 ergeben, werden mit 400 abgelehnt.

## Tests

- Tabellengetriebene Tests für `distribute`, darunter 1 Cent auf 3 Ziele, ein erreichtes Ziel und keine Ziele.
- Ein Eigenschaftstest: Für 1.000 zufällige Eingaben ist die Summe der Teilbeträge immer gleich dem Übertrag.
- Idempotenz und das Nachholen mehrerer Monate.
