# Schritt 05: Buchungen

**Ziel:** Buchungen erfassen, ändern, löschen, suchen und filtern (US-05, US-07, US-08), plus Monatserfassung in einem Rutsch.

**Lies zuerst:** `docs/API.md` Abschnitt „Buchungen“, `docs/DATA_MODEL.md` (Transaction).

## Aufgaben

1. Zod-Schemas in `src/lib/validation.ts`:
   - `amountCents`: ganze Zahl, größer 0, höchstens 100.000.000
   - `date`: gültiges Datum, höchstens 1 Jahr in der Zukunft
   - `description`: 1 bis 120 Zeichen, getrimmt
   - `note`: höchstens 1.000 Zeichen
   - `type` passt zur Art der Kategorie, sonst 400 mit „Diese Kategorie gehört nicht zu Einnahmen.“ (bzw. Ausgaben)
2. Beim Speichern `month` aus `bookedAt` in Europe/Berlin setzen. Wird nur ein Datum ohne Uhrzeit übergeben, gilt 12:00 Berliner Zeit. So kippt der Tag bei Zeitumstellungen nicht.
3. **POST** legt eine Buchung an und gibt `budgetImpact` zurück (siehe API.md). Das Feld `alerts` bleibt vorerst leer; es wird in Schritt 11 befüllt. Die Stelle dafür als Funktion `afterTransactionWrite(userId, tx)` vorbereiten.
4. **PATCH und DELETE** prüfen die Eigentümerschaft (sonst 404). Buchungen in abgeschlossenen Monaten dürfen geändert werden; dann im Ergebnis `warning: "MONTH_CLOSED"` mitliefern. Der Übertrag wird nicht automatisch neu berechnet; das ist in DECISIONS.md festgehalten.
5. **GET mit Filtern:**
   - `month`, `categoryId`, `type`, `recurring` (true/false)
   - `q` durchsucht Beschreibung und Notiz ohne Rücksicht auf Groß- und Kleinschreibung. Ist `q` eine Zahl wie „64,30“, wird zusätzlich nach dem Betrag gesucht.
   - Sortierung `bookedAt desc, id desc`, Cursor-Pagination.
   - Jede Buchung enthält Kategorie (Name, Farbe), `isRecurring`, `hasReceipt` und `flagged` (Letzteres ab Schritt 11, bis dahin `false`).
6. **POST /bulk** für die Monatserfassung: bis zu 100 Einträge in einer Datenbanktransaktion. Ist ein Eintrag fehlerhaft, wird nichts gespeichert, und die Antwort nennt für jeden fehlerhaften Eintrag Index und Feld.
7. `GET /api/transactions/summary?month=`: Anzahl, Einnahmen, Ausgaben, Saldo, Ausgaben pro Tag (Array mit `daysInMonth` Werten) und den Durchschnitt pro Tag ohne Fixkosten.

## Akzeptanzkriterien

- [ ] `GET /api/transactions?month=2026-10` liefert für den Demo-Nutzer 22 Buchungen, und die Summary zeigt 367.000 / 176.847 / 190.153 Cent.
- [ ] Die Suche „rewe“ findet „REWE Wocheneinkauf“; die Suche „64,30“ findet dieselbe Buchung.
- [ ] Der Durchschnitt pro Tag ohne Fixkosten für Oktober bis zum 12. ist 5.255 Cent (Fixkosten nach SPEC, siehe DECISIONS.md).
- [ ] Ein Bulk-Request mit einem fehlerhaften Eintrag speichert nichts und meldet den Index.
- [ ] Eine Ausgabe auf eine Einnahmenkategorie wird mit 400 abgelehnt.

## Tests

- Validierung (Grenzwerte), Monatszuordnung kurz vor Mitternacht und an Tagen der Zeitumstellung, Suche, Pagination ohne Dopplungen, Bulk ganz oder gar nicht, Mandantentrennung.
