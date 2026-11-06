# Design und Animation

Gilt für den späteren Frontend-Bau. Vorlage ist das Dark-Mockup auf dem Canvas „Expenses Tracker Mockup“.

## Tokens

```css
:root {
  --bg: #0A1222;        /* Seitenhintergrund */
  --nav: #070E1B;       /* Navigation */
  --panel: #101A2E;     /* Flächen */
  --raised: #16223A;    /* Aktiv, Hover, Balken-Hintergrund */
  --line: #22304D;      /* Trennlinien */
  --line-strong: #33446A;
  --text: #E9EEF8;
  --text-2: #A7B4D0;
  --muted: #8593B3;
  --primary: #2F6BFF;   /* Buttons, Auswahl */
  --data: #3D7EFF;      /* Datenlinien, Balken */
  --data-2: #7AA8FF;    /* Prognose, Einnahmen, Links */
  --over: #EC835A;      /* Überschritten, immer mit Symbol und Text */
  --warn: #FAB219;      /* Warnschwelle, immer mit Symbol und Text */
  --ok: #7FD39E;
  --danger: #C23B3B;    /* Löschen */
}
```

Hell (US-28), über `[data-theme="light"]`:

```css
[data-theme="light"] {
  --bg: #F3F5FA; --nav: #FFFFFF; --panel: #FFFFFF; --raised: #E9EEF8;
  --line: #D5DCEA; --line-strong: #B8C3DA;
  --text: #0E1729; --text-2: #3E4C6B; --muted: #5B6886;
  --primary: #2F6BFF; --data: #2F6BFF; --data-2: #1D4FD1;
  --over: #C2410C; --warn: #A16207; --ok: #15803D; --danger: #B91C1C;
}
```

- **Kategorien** in fester Reihenfolge, geprüft auf Farbsehschwäche gegen `--panel`: `#3987E5`, `#D95926`, `#199E70`, `#C98500`, `#D55181`, `#008300`, `#9085E9`. Neue Kategorien bekommen die nächste freie Farbe. Eine achte Kategorie nimmt eine Farbe erneut und unterscheidet sich zusätzlich über das Muster.
- **Ecken:** überall 0. Bereiche stoßen ohne Abstand aneinander, getrennt durch 1 px `--line` (Container mit `gap: 1px; background: var(--line)`).
- **Schrift:** Archivo (variable Breite). Überschriften mit `font-stretch: 125%`, Gewicht 800. Zahlen mit `font-variant-numeric: tabular-nums` und `font-stretch: 110%`.
- Texte in Satzschreibung, keine Großbuchstaben-Labels.
- Status nie nur über Farbe: immer Symbol und Wort dazu, zum Beispiel „Überschritten“.

## Animationen

Bibliothek: Motion (`motion/react`). Jede Animation respektiert `prefers-reduced-motion`. Dazu `<MotionConfig reducedMotion="user">` um die App legen und CSS-Animationen in `@media (prefers-reduced-motion: reduce)` abschalten.

**Kurven:**
- Standard: `cubic-bezier(.2,.7,.2,1)`
- Linien-Enthüllung: `cubic-bezier(.45,0,.2,1)`

| Wo | Was | Dauer | Verzögerung |
|---|---|---|---|
| Übersicht, Laden | Kopfzeile gleitet 10 px hoch und blendet ein | 550 ms | 0 |
| Übersicht, Laden | Burn-Chart wird von links nach rechts enthüllt (`clip-path: inset(0 100% 0 0 → 0)`) | 1300 ms | 200 ms |
| Übersicht, Laden | Punkt „heute“ ploppt auf (Skalierung 0,4 → 1,2 → 1) | 450 ms | 750 ms |
| Übersicht, Laden | Prognose-Endpunkt ploppt auf | 450 ms | 1400 ms |
| Übersicht, Laden | Hauptzahl „Noch … bis zum Budget“ zählt hoch (ease-out cubic) | 1100 ms | 200 ms |
| Übersicht, Laden | Budgetbalken wachsen von links (`scaleX`), gestaffelt | 800 ms | 450 ms + 70 ms × Index |
| Übersicht, Laden | Ringdiagramm dreht sich ein (−120° → 0°, Skalierung 0,8 → 1) | 900 ms | 300 ms |
| Alle Säulendiagramme, Laden | Säulen wachsen von unten (`scaleY`), gestaffelt | 700 ms | 25 bis 60 ms × Index |
| Zeitraum- oder Monatswechsel | Säulenhöhen gleiten auf die neuen Werte (Layout- oder Höhen-Transition), nicht neu aufbauen | 450 ms | 0 |
| Warnschwelle verschieben | Markierung gleitet mit | 450 ms | 0 |
| Buchung erfassen, Betrag tippen | Wirkungsbalken passt Breite an, Farbe wechselt bei Überschreitung | 450 ms | 0 |
| Buchungsliste filtern | Zeilen blenden ein und aus (`AnimatePresence`, Layout-Animation) | 250 ms | 0 |
| Neuer Alert | Leiste fährt von oben ein (Höhe und Deckkraft) | 300 ms | 0 |
| Seitenwechsel | Inhalt blendet über, keine Rutsch-Effekte | 200 ms | 0 |

**Regeln:**
- Animiert wird nur, was eine Veränderung zeigt oder beim ersten Laden Orientierung gibt. Keine Endlos-Animationen und keine Hover-Effekte auf jedem Element.
- Pro Ansicht gibt es eine zusammenhängende Lade-Sequenz. Bei der Rückkehr zur Ansicht wird sie nicht wiederholt (Merker im Session-State).
- Zahlen zählen nur in der Hauptkennzahl hoch, nicht in Tabellen.
- Diagramme erhalten zusätzlich eine Tabellenansicht oder ein `aria-label` mit den Kernwerten.
