# Schritt 20: Konto, helles Design und Erklärungen

**Ziel:** Kontoseite nach `Konto.dc.html`, Umschalten zwischen Hell und Dunkel (US-28) und kurze Erklärungen zu Fachbegriffen (US-25).

**Lies zuerst:** `docs/mockup/Konto.dc.html`, `docs/DESIGN.md` (Hell-Tokens), `docs/SPEC.md` Abschnitt 1 (Begriffe).

## Aufgaben

1. **`/konto`:**
   - Profil mit Notizen
   - Design: Dunkel, Hell oder System. Wirkt sofort, wird gespeichert und beim Laden ohne Aufblitzen angewendet (Theme serverseitig aus den Einstellungen setzen, bei „System“ ein kleines Inline-Skript im `<head>`).
   - Erklärungen an oder aus; Warnschwelle
   - Anomalie-Warnung mit Schalter und den drei Einstellungen
   - Passwort ändern, Link zum Zurücksetzen senden
   - Datenexport (JSON), Abmelden
   - Konto löschen mit Eingabe von „LÖSCHEN“ und Passwort, danach Weiterleitung zur Login-Seite mit der Meldung „Dein Konto wurde gelöscht.“
2. **Helles Design:**
   - Alle Seiten mit den Hell-Tokens aus `DESIGN.md` prüfen.
   - Kategorienfarben gegen die helle Fläche prüfen (Kontrast mindestens 3:1) und bei Bedarf mit einer helleren bzw. dunkleren Stufe derselben Farbe ersetzen.
   - Ein Screenshot pro Seite in beiden Themes für die Abnahme.
3. **Erklärungen (US-25):**
   - Ein kleines „?“ neben Begriffen wie Budget, Auslastung, Warnschwelle, Prognose, Übertrag, Plan-Tempo und Fixkosten.
   - Öffnet per Klick oder Tastatur eine kurze Erklärung (Popover, mit Esc schließbar). Die Texte stehen in `src/content/glossar.ts` und stammen aus `SPEC.md` Abschnitt 1, umformuliert für Laien in höchstens zwei Sätzen.
   - Ist `showHelp` aus, werden die „?“ nicht angezeigt.

## Akzeptanzkriterien

- [ ] Beim Wechsel auf Hell gibt es kein Aufblitzen beim Neuladen, und alle Seiten sind lesbar (Kontrastprüfung mit axe ohne Fehler).
- [ ] Konto löschen im Browser entfernt den Nutzer; ein erneuter Login ist nicht möglich.
- [ ] Die Erklärungen sind per Tastatur erreichbar und verschwinden mit `showHelp = false`.

## Tests

- Playwright: Theme-Wechsel und Persistenz, Konto löschen, Erklärungen.

## Design-Prüfung (vor dem Abhaken)

Nach CLAUDE.md, Abschnitt „Design-Skills“:

1. Jede neue Seite bei 1440 und 390 px ansehen (Playwright-MCP) und mit dem Mockup vergleichen.
2. Für jede neue Seite `/impeccable critique` und `/impeccable audit` ausführen und die Funde beheben, soweit sie nicht gegen Mockup oder DESIGN.md verstoßen.
3. Danach `/impeccable polish`.
4. Ergebnis kurz in PROGRESS.md notieren.
