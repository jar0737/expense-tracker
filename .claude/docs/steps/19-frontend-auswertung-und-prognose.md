# Schritt 19: Auswertung, Prognose und Export

**Ziel:** Die Analyse-Seiten mit allen Diagrammen und der Export-Dialog.

**Lies zuerst:** `docs/mockup/Auswertung.dc.html`, `docs/mockup/Prognose.dc.html`, `docs/API.md` Abschnitte Auswertung, Prognose und Export, `docs/DESIGN.md`.

## Aufgaben

1. **`/auswertung`:**
   - Umschalter 3, 6, 12 oder 24 Monate (in der URL). Bei fehlenden Daten erscheint der Hinweis aus dem Mockup.
   - Kennzahlen: Vormonat, Durchschnitt, teuerster Monat, übertragen
   - Säulen pro Monat mit Budgetlinie, Hover-Info und schraffiertem laufendem Monat. Beim Wechsel des Zeitraums gleiten bestehende Säulen auf neue Höhen, neue wachsen hinzu.
   - Kalender der Tagesausgaben (Monatsauswahl, Standard: letzter abgeschlossener Monat), Wochentag-Balken mit einem Satz zur Auffälligkeit, Veränderung je Kategorie (zweiseitige Balken), Monatstabelle
2. **`/prognose`:**
   - Umschalter 3, 6 oder 12 Monate
   - Fächerdiagramm für das Hauptsparziel mit Ziellinie, Zieldatum und Punkt beim Erreichen. Weitere Ziele über eine Auswahl über dem Diagramm.
   - Überschrift und Satz wie im Mockup, aus den Daten formuliert
   - Kennzahlen und Säulen der erwarteten Ausgaben mit Spanne
   - Empfehlungstabelle mit Mini-Balken, „Empfehlungen übernehmen“
   - Der Disclaimer ist immer sichtbar
3. **Export-Dialog**, erreichbar aus Prognose, Übersicht und Buchungen:
   - Inhalt per Checkbox wählen, Format PDF oder CSV
   - Fortschritt anzeigen, die Datei per Download ausliefern

## Akzeptanzkriterien

- [ ] Beim Wechsel 6 → 12 Monate gleiten die Säulen; es gibt keinen Sprung und kein Flackern.
- [ ] Die Prognose für den Demo-Nutzer zeigt beim Notgroschen den Monat des Erreichens nach dem Zieldatum mit dem Status „Verzögert“.
- [ ] Der CSV-Export lädt eine Datei, die sich in Excel korrekt öffnet.
- [ ] Jedes Diagramm hat eine Tabellenansicht, die ein Screenreader vorliest.

## Tests

- Playwright: Zeitraumwechsel, Prognose-Umschalter, Export (Download prüfen).

## Design-Prüfung (vor dem Abhaken)

Nach CLAUDE.md, Abschnitt „Design-Skills“:

1. Jede neue Seite bei 1440 und 390 px ansehen (Playwright-MCP) und mit dem Mockup vergleichen.
2. Für jede neue Seite `/impeccable critique` und `/impeccable audit` ausführen und die Funde beheben, soweit sie nicht gegen Mockup oder DESIGN.md verstoßen.
3. Danach `/impeccable polish`.
4. Ergebnis kurz in PROGRESS.md notieren.
