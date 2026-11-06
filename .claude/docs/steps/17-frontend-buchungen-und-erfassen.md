# Schritt 17: Buchungen und Erfassen

**Ziel:** Die Buchungsliste und die Erfassung, auf dem Desktop und als schnelle Handy-Eingabe.

**Lies zuerst:** `docs/mockup/Buchungen.dc.html`, `docs/mockup/Erfassen.dc.html`, `docs/mockup/M_Erfassen.dc.html`, `docs/API.md` Abschnitte Buchungen, Wiederkehrend, Vorlagen und Belege.

## Aufgaben

1. **`/buchungen`:**
   - Säulen „Ausgaben pro Tag“ mit Hover-Info und gekapptem Fixkosten-Tag
   - Warnung bei ungewöhnlichem Ausgabeverhalten mit „Das war ich“ und „Buchungen prüfen“. Letzteres filtert auf die markierten Buchungen.
   - Filter: Suche, Monat, Kategorie, Typ. Sie stehen in der URL, damit ein Link auf eine gefilterte Ansicht funktioniert. Die Suche wartet 300 ms nach der letzten Eingabe.
   - Summenzeile und Tabelle mit Markierungen „monatlich“, „Beleg“ und „auffällig“
   - Endloses Nachladen per Cursor
   - Beim Filtern blenden Zeilen ein und aus (`AnimatePresence`, `layout`)
   - Bearbeiten im Dialog; Löschen mit Bestätigung und einer „Rückgängig“-Option im Toast für 5 Sekunden
2. **`/erfassen`:**
   - Umschalter Ausgabe/Einnahme, großes Betragsfeld, Kategorie-Chips, Datum, Beschreibung, Wiederholung, Notiz
   - Panel **„Auswirkung auf …“**: berechnet beim Tippen lokal aus den Budgetdaten, mit Gleit-Animation. Nach dem Speichern wird es mit `budgetImpact` aus der Antwort abgeglichen.
   - „Speichern“ und „Speichern und weitere erfassen“ (Formular leeren, Kategorie behalten, Fokus aufs Betragsfeld)
   - Neue Alerts aus der Antwort erscheinen als Hinweis
   - **Beleg scannen:** Upload per Ziehen und Ablegen oder Klick; auf dem Handy öffnet `capture="environment"` direkt die Kamera. Fortschritt anzeigen; Fehler (zu groß, falscher Typ) als klare Meldung.
   - **Vorlagen:** als Kacheln, ein Klick füllt das Formular; „Aktuelle Eingabe als Vorlage speichern“
   - **Monatserfassung** als Tabelle: Tab und Enter springen zum nächsten Feld, „Zeile hinzufügen“, Speichern per Bulk-Endpunkt. Fehler erscheinen an der jeweiligen Zeile.
3. **Mobil** nach `M_Erfassen.dc.html`: Vollbild-Formular mit fester Speichern-Leiste unten, Kategorie-Chips und Auswirkungsbalken. Ziel: eine Ausgabe in unter 10 Sekunden erfassen (laufende Erfassung laut Doku).

## Akzeptanzkriterien

- [ ] Eine Ausgabe erfassen, die Liste aktualisiert sich ohne Neuladen, und die Übersicht zeigt den neuen Stand.
- [ ] Die Suche „rewe“ und der Filter „Freizeit“ funktionieren und stehen in der URL.
- [ ] Die Monatserfassung speichert 4 Zeilen auf einmal; eine fehlerhafte Zeile wird markiert, und nichts wird gespeichert.
- [ ] Ein Beleg-Upload am Handy (Playwright mit mobilem Gerät) verknüpft den Beleg mit der Buchung.
- [ ] Alles ist ohne Maus bedienbar.

## Tests

- Playwright: Erfassen, Bearbeiten, Löschen mit Rückgängig, Filter, Bulk, Vorlage anwenden, Beleg hochladen.

## Design-Prüfung (vor dem Abhaken)

Nach CLAUDE.md, Abschnitt „Design-Skills“:

1. Jede neue Seite bei 1440 und 390 px ansehen (Playwright-MCP) und mit dem Mockup vergleichen.
2. Für jede neue Seite `/impeccable critique` und `/impeccable audit` ausführen und die Funde beheben, soweit sie nicht gegen Mockup oder DESIGN.md verstoßen.
3. Danach `/impeccable polish`.
4. Ergebnis kurz in PROGRESS.md notieren.
