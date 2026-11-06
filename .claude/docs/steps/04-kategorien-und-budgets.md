# Schritt 04: Kategorien und Budgets

**Ziel:** Kategorien verwalten (US-24), Budgets je Kategorie setzen (US-06) und die Budget-Ansicht mit Daten versorgen.

**Lies zuerst:** `docs/SPEC.md` 3.1, `docs/API.md` Abschnitt „Kategorien und Budgets“, `docs/DATA_MODEL.md` (Category, CategoryBudget).

## Aufgaben

1. `src/server/services/categories.ts` und die Routen dazu:
   - Liste mit aktuellem Budget, sortiert nach `sortOrder`
   - Anlegen; ohne angegebene Farbe die nächste freie aus der Palette
   - Umbenennen, Farbe ändern, sortieren
   - Name eindeutig pro Nutzer und Art, sonst 409 mit „Diese Kategorie gibt es schon.“
2. **Löschen (US-24):**
   - Ohne Buchungen, Regeln und Vorlagen: direkt löschen.
   - Sonst ist `moveTo` Pflicht. Ohne `moveTo` antwortet der Endpunkt mit 409 und `details: { transactionCount, ruleCount, templateCount }`, damit der Dialog „15 Buchungen sind zugeordnet“ zeigen kann.
   - Mit `moveTo` in einer Transaktion: Buchungen, Regeln und Vorlagen umhängen, Budgets der gelöschten Kategorie entfernen, Kategorie löschen. Die Zielkategorie muss dem Nutzer gehören, dieselbe Art haben und darf nicht die zu löschende sein.
   - Bezieht sich ein Alert auf die Kategorie, wird `categoryId` auf die Zielkategorie gesetzt.
3. **Budgets:**
   - `PUT /api/budgets/:month` setzt die Kategorie-Budgets ab diesem Monat (Upsert auf `effectiveFrom`).
   - Monate in der Vergangenheit sind gesperrt (409), damit abgeschlossene Monate unverändert bleiben.
   - Betrag 0 ist erlaubt und bedeutet „kein Budget“.
4. `GET /api/budgets/:month` liefert:
   - `totalCents`, `assignedCents` und `freeCents` (wenn `monthlyTotalCents` gesetzt ist)
   - `warnThresholdPct`
   - je Kategorie: `budgetCents`, `spentCents`, `utilizationPct`, `status` und `budgetSharePct` (Anteil am Monatsbudget, für den Verteilungsbalken)
5. `GET /api/budgets/history?months=6`: Auslastung in Prozent je Kategorie und abgeschlossenem Monat (Farbtabelle im Mockup).

## Akzeptanzkriterien

- [ ] Für den Demo-Nutzer liefert `GET /api/budgets/2026-10` bei Freizeit `spentCents 23150`, `utilizationPct 116`, `status OVER` und bei Abos & Verträge `WARN` (86 %).
- [ ] Wird die Warnschwelle in den Einstellungen auf 90 gesetzt, wechselt Abos & Verträge auf `OK`.
- [ ] Eine Kategorie mit Buchungen lässt sich ohne `moveTo` nicht löschen; mit `moveTo` landen alle Buchungen in der Zielkategorie, und die Summen bleiben gleich.
- [ ] Ein neues Budget ab November ändert die Auswertung für Oktober nicht.
- [ ] Nutzer B kann keine Kategorie von Nutzer A sehen, ändern oder als `moveTo` benutzen.

## Tests

- Service-Tests für alle Fälle oben.
- Ein Test auf Datenintegrität: Nach dem Löschen mit Verschieben ist die Gesamtsumme aller Buchungen unverändert.
- Mandantentrennung für jeden Endpunkt.
