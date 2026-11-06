# Schritt 06: Wiederkehrende Buchungen und Vorlagen

**Ziel:** Regeln, die Buchungen automatisch anlegen, und Vorlagen für die Schnellerfassung (US-26).

**Lies zuerst:** `docs/DATA_MODEL.md` (RecurringRule, Template), `docs/API.md` Abschnitte „Wiederkehrend und Vorlagen“ und „Jobs“.

## Aufgaben

1. **Terminberechnung** in `src/server/domain/recurrence.ts`, als reine Funktion `occurrences(rule, from, to)`:
   - Wöchentlich: gleicher Wochentag.
   - Monatlich, quartalsweise und jährlich: gleicher Tag im Monat. Gibt es den Tag nicht (31. im April), wird der letzte Tag des Monats genommen. Im Folgemonat gilt wieder der ursprüngliche Tag.
   - `endDate` und `pausedAt` beachten.
2. **Erzeugen** in `src/server/jobs/recurring.ts`: `materializeDue(now)` legt für alle Regeln mit `nextRunDate ≤ now` die fälligen Buchungen an und setzt `nextRunDate` weiter.
   - Idempotent: Der eindeutige Index `(recurringRuleId, bookedAt)` verhindert Dopplungen, auch wenn der Job zweimal parallel läuft.
   - Nach jeder erzeugten Buchung `afterTransactionWrite` aufrufen (vorbereitet in Schritt 05).
3. **Auslösen:**
   - Über `POST /api/cron/recurring` mit `CRON_SECRET`, gedacht für einen täglichen Cron um 03:00.
   - Zusätzlich beim Laden des Dashboards für den angemeldeten Nutzer (`materializeDueForUser`). So stimmen die Daten auch, wenn der Cron einmal ausfällt.
4. **CRUD-Endpunkte für Regeln:**
   - Beim Anlegen mit Startdatum heute oder in der Vergangenheit sofort materialisieren. Liegt der Start in der Vergangenheit, höchstens 12 Monate rückwirkend, danach 400.
   - Ändern wirkt nur auf zukünftige Buchungen.
   - Löschen behält bestehende Buchungen; deren `recurringRuleId` wird `null`.
5. **Vorlagen:** CRUD und `POST /api/templates/:id/apply`. `apply` legt eine Buchung mit Datum heute an (optional mit abweichendem Betrag im Body) und erhöht `useCount`. Die Liste ist nach `useCount desc` sortiert.

## Akzeptanzkriterien

- [ ] Eine Regel am 31., monatlich ab Januar, erzeugt Buchungen am 31.01., 28.02. (bzw. 29.02. im Schaltjahr), 31.03. und 30.04.
- [ ] Zwei parallele Aufrufe von `/api/cron/recurring` erzeugen keine doppelten Buchungen.
- [ ] Ohne gültigen `CRON_SECRET` antwortet der Cron-Endpunkt mit 401.
- [ ] Für den Demo-Nutzer erzeugt der Job am 01.11.2026 genau die sechs Buchungen, die am 1. fällig sind.
- [ ] Eine Vorlage anwenden erzeugt eine Buchung von heute und erhöht `useCount`.

## Tests

- Tabellengetriebene Tests für `occurrences` (alle Frequenzen, Monatsenden, Schaltjahr, Pause, Enddatum).
- Idempotenz: den Job zweimal laufen lassen und die Anzahl Buchungen prüfen.
- Vorlagen und Mandantentrennung.
