# Schritt 12: Export

**Ziel:** Eine Finanzübersicht der letzten 12 Monate als PDF und CSV, etwa als Nachweis für eine Kreditanfrage.

**Lies zuerst:** `docs/SPEC.md` 3.9, `docs/API.md` (`POST /api/export`), `docs/DESIGN.md` (Farben für das PDF).

## Aufgaben

1. `src/server/services/export.ts` sammelt die Daten über die Services aus 04, 05, 08, 09 und 10, ohne eigene Rechenlogik.
2. **CSV:**
   - UTF-8 mit BOM, `;` als Trenner, Dezimalkomma, Datum `TT.MM.JJJJ`.
   - Ein Abschnitt pro Teil, getrennt durch eine Leerzeile:
     - Monatsübersicht
     - Budgets
     - Prognose
     - Sparziele
     - Buchungen (falls gewählt)
   - Spaltenköpfe auf Deutsch.
   - Werte, die mit `=`, `+`, `-` oder `@` beginnen, mit `'` voranstellen. Das schützt vor Formel-Injection in Excel.
3. **PDF** serverseitig, etwa mit `@react-pdf/renderer` oder `pdfkit`. Die Wahl in DECISIONS.md begründen. Inhalt:
   - Kopf: „Finanzübersicht“, Name, Zeitraum, Erstellungsdatum
   - Tabelle der 12 Monate: Einnahmen, Ausgaben, Saldo, Übertrag
   - Einfaches Säulendiagramm der Ausgaben mit Budgetlinie, als Vektorgrafik
   - Budgets je Kategorie, Prognose und Sparziele, je nach Auswahl
   - Fußzeile mit Seitenzahl und dem Hinweis „Hochrechnung aus eigenen Buchungen, keine Finanzberatung.“
   - Hell gestaltet, damit es sich gut drucken lässt: weißer Grund, Akzent `#2F6BFF`, Schrift Archivo (eingebettet)
4. Antwort mit `Content-Disposition: attachment; filename="finanzuebersicht-2026-10.pdf"` bzw. `.csv`.
5. Begrenzung: höchstens 10 Exporte pro Stunde und Nutzer. Inhalte werden nicht in Logs geschrieben.

## Akzeptanzkriterien

- [ ] Die CSV öffnet sich in Excel mit deutscher Ländereinstellung ohne Importdialog; Umlaute und Beträge stimmen.
- [ ] Das PDF für den Demo-Nutzer zeigt 12 Monate (Oktober 2025 bis September 2026; Monate ohne Daten mit „keine Daten“) und die Prognose.
- [ ] Eine Buchungsbeschreibung „=SUMME(A1)“ erscheint in der CSV als Text.
- [ ] Ohne Login: 401.

## Tests

- CSV: Aufbau, BOM, Escaping von `;`, Anführungszeichen und Zeilenumbrüchen, Formel-Schutz.
- PDF: wird erzeugt, ist größer als 0 Byte, beginnt mit `%PDF`, und der extrahierte Text enthält „Finanzübersicht“ und den Disclaimer.
