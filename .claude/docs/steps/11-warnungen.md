# Schritt 11: Warnungen

**Ziel:** Hinweise in der App bei Budgetschwelle, Überschreitung und auffälligem Ausgabeverhalten.

**Lies zuerst:** `docs/SPEC.md` 3.7, `docs/DATA_MODEL.md` (Alert, UserSettings).

## Aufgaben

1. `src/server/domain/anomaly.ts`: `findAnomalyWindows(expenses, { count, minCents, windowHours })`.
   - Gleitendes Zeitfenster über die nach Zeit sortierten Ausgaben über `minCents`.
   - Überlappende Treffer werden zu einem Fenster zusammengeführt.
   - Ergebnis je Fenster: `{ from, to, transactionIds, totalCents }`.
2. `afterTransactionWrite(userId, tx)` aus Schritt 05 umsetzen:
   - **Budget:** Auslastung der Kategorie im Monat berechnen. Beim ersten Erreichen der Warnschwelle einen Alert `BUDGET_THRESHOLD`, beim ersten Überschreiten von 100 % einen Alert `BUDGET_EXCEEDED`; jeweils höchstens einer pro Kategorie und Monat.
   - **Anomalie** (nur wenn `anomalyEnabled`): die Ausgaben der letzten `windowHours` × 2 prüfen. Für ein neues Fenster einen Alert `ANOMALY` anlegen; überschneidet es sich mit einem offenen Alert, diesen erweitern statt einen neuen anzulegen.
   - Die neuen Alerts werden in der POST-Antwort unter `alerts` zurückgegeben.
3. Wird eine Buchung geändert oder gelöscht, werden betroffene `BUDGET_*`-Alerts nicht automatisch entfernt. Das Dashboard zeigt aber immer den aktuellen Status aus den Daten. Diese Regel in DECISIONS.md festhalten.
4. Endpunkte:
   - `GET /api/alerts?open=true` liefert die Alerts mit einer fertig formulierten deutschen Meldung (`message`), zum Beispiel „4 Ausgaben über 50 € innerhalb von 72 Stunden, zusammen 289,60 €.“
   - `POST /api/alerts/:id/ack` bestätigt einen Alert.
5. In der Buchungsliste (Schritt 05) `flagged: true` setzen für Buchungen, die in einem offenen `ANOMALY`-Alert stehen.
6. Die Einstellungen für Anomalien kommen über `PATCH /api/me/settings`. Grenzen: `count` 2 bis 20, `minCents` 1.000 bis 100.000, `windowHours` 24, 72 oder 168.

## Akzeptanzkriterien (Seed-Daten)

- [ ] Werden die Oktober-Buchungen in zeitlicher Reihenfolge eingespielt, entsteht mit der Buchung „Aldi Süd“ am 11.10. genau ein `ANOMALY`-Alert. Er umfasst Konzertkarten, Aral Tankstelle, Kino und Abendessen sowie Aldi Süd, zusammen 28.960 Cent; das ist der Stand im Mockup. Die Buchung „REWE Wocheneinkauf“ vom 12.10. (64,30 €) erweitert diesen Alert auf 5 Buchungen und 35.390 Cent, statt einen zweiten anzulegen.
- [ ] Es gibt `BUDGET_EXCEEDED` für Freizeit und `BUDGET_THRESHOLD` für Abos & Verträge.
- [ ] Eine weitere Ausgabe in Freizeit erzeugt keinen zweiten `BUDGET_EXCEEDED`.
- [ ] Mit `anomalyEnabled = false` entstehen keine Anomalie-Alerts.
- [ ] Es werden nie Mails verschickt.

## Tests

- Unit-Tests für `findAnomalyWindows`: genau an der Grenze, knapp darunter, überlappende Fenster, Ausgaben unter `minCents`.
- Integrationstests für die Erzeugung der Alerts und die Bestätigung.
