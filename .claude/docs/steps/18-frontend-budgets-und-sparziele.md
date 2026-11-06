# Schritt 18: Budgets und Sparziele

**Ziel:** Budgets und Kategorien verwalten, Sparziele führen, nach den Mockups.

**Lies zuerst:** `docs/mockup/Budgets.dc.html`, `docs/mockup/Sparziele.dc.html`, `docs/API.md` Abschnitte Kategorien und Budgets, Sparziele und Empfehlungen.

## Aufgaben

1. **`/budgets`:**
   - Verteilungsbalken: Breite = Budget, Füllhöhe = ausgegeben, schraffiert bei Überschreitung, mit Legende
   - Regler für die Warnschwelle; speichert 500 ms nach der letzten Bewegung. Die Markierungen in der Tabelle gleiten mit.
   - **Empfehlungs-Karte** mit „Übernehmen“, „Anpassen“ (öffnet die Budgets mit vorausgefüllten Werten) und „Ignorieren“. Daneben die Farbtabelle der letzten 6 Monate.
   - **Tabelle der Kategorien:** Budget direkt in der Zeile bearbeiten (Enter speichert, Esc bricht ab), Auslastungsbalken, Status mit Symbol und Wort, Bearbeiten, Löschen
   - **Neue Kategorie:** Name, Farbe aus der Palette (Auswahl per Tastatur möglich), Budget, Vorschau
   - **Löschdialog (US-24):** nennt die Anzahl der Buchungen, Regeln und Vorlagen aus der 409-Antwort und fragt nach der Zielkategorie
2. **`/sparziele`:**
   - Karten je Ziel: Stand, Fortschritt mit schraffierter Prognose bis zum Zieldatum, Status, Erklärung
   - Verteilung des Restbudgets mit Regler bei zwei Zielen; bei mehr Zielen ein Feld je Ziel mit Summenanzeige, die 100 % erreichen muss
   - Gestapelte Säulen der Überträge, inklusive Monaten mit 0 und Begründung
   - Formular „Neues Sparziel“, Bearbeiten, Archivieren

## Akzeptanzkriterien

- [ ] Die Warnschwelle auf 90 % setzen: Abos & Verträge wechselt in der Tabelle und in der Übersicht auf „Im Rahmen“.
- [ ] Eine Empfehlung übernehmen ändert die Budgets ab dem nächsten Monat; der laufende Monat bleibt gleich.
- [ ] Gesundheit löschen und die Buchungen nach Sonstiges verschieben; die Summen der Übersicht bleiben gleich.
- [ ] Die Verteilung 60/40 speichern; die Beispielrechnung zeigt 187,44 € und 124,96 € für 312,40 €.

## Tests

- Playwright für alle Akzeptanzkriterien.
- Komponenten-Test für die Summenprüfung der Anteile.

## Design-Prüfung (vor dem Abhaken)

Nach CLAUDE.md, Abschnitt „Design-Skills“:

1. Jede neue Seite bei 1440 und 390 px ansehen (Playwright-MCP) und mit dem Mockup vergleichen.
2. Für jede neue Seite `/impeccable critique` und `/impeccable audit` ausführen und die Funde beheben, soweit sie nicht gegen Mockup oder DESIGN.md verstoßen.
3. Danach `/impeccable polish`.
4. Ergebnis kurz in PROGRESS.md notieren.
