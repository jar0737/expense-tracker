# Design und Animation

Gilt für das Frontend. Seit 27.11.2026 (Entscheidung des Projektinhabers, siehe `DECISIONS.md`) trägt die ganze App den Look der Startseite `mockup/landing-3d.html`: Nachtblau, ein Mint-Signal, Glasflächen, runde Ecken, Satoshi. Seitenaufbau, Texte und Diagrammformen kommen weiter aus den App-Mockups in `mockup/`. Wo ein Mockup eine alte Farbe nennt, gilt das Token mit demselben Namen.

## Welt in einem Satz

Der Monat ist ein Ort, über den man blickt: Die Ausgaben steigen als Mint-Linie, das Budget ist eine gläserne Decke, und die Prognose läuft über heute hinaus. In der App zeigt sich das in Schrift, Farbe, Dichte und einer Signatur: **Das Budget ist in jedem Diagramm eine helle Decke (Linie plus schwaches Band), und was sie durchbricht, wird orange.** Navigation, Formulare und Tabellen bleiben die bekannten Web-Bausteine.

## Tokens

Als CSS-Variablen in `src/app/globals.css`, in Tailwind als Farben verfügbar (`bg-panel`, `text-muted` …). Dunkel ist Standard, Hell über `[data-theme="light"]` auf `<html>`.

| Token | Dunkel | Hell | Zweck |
|---|---|---|---|
| `--bg` | `#050811` | `#F4F6FB` | Seitenhintergrund |
| `--nav` | `#070C1A` | `#FFFFFF` | Navigation |
| `--panel` | `#0B1226` | `#FFFFFF` | Flächen |
| `--raised` | `#131C38` | `#EBEFF7` | Aktiv, Hover, Balken-Hintergrund |
| `--glass` | `rgba(10,16,34,.72)` | `rgba(255,255,255,.78)` | Schwebende Flächen: Dialog, Tab-Leiste, Kopfzeile beim Scrollen (mit `backdrop-filter: blur(16px)`) |
| `--line` | `rgba(150,175,230,.14)` | `rgba(20,35,80,.12)` | Trennlinien |
| `--line-strong` | `rgba(150,175,230,.28)` | `rgba(20,35,80,.24)` | Ränder von Feldern und Ghost-Buttons |
| `--text` | `#F2F5FF` | `#0B1220` | Text |
| `--text-2` | `#C3CBE4` | `#3A4767` | Zweittext |
| `--muted` | `#93A0C2` | `#5B6786` | Hinweise, Achsen |
| `--primary` | `#5DF0A8` | `#5DF0A8` | Buttons, Auswahl (Fläche) |
| `--primary-hover` | `#34D38E` | `#34D38E` | |
| `--primary-ink` | `#03201A` | `#03201A` | Text auf `--primary` |
| `--data` | `#5DF0A8` | `#0B8A5F` | Datenlinien, Balken (nur Grafik, kein Text) |
| `--data-2` | `#8FA3D6` | `#4F63A3` | Fixkosten, Vormonat, zweite Reihe |
| `--forecast` | `#7FF7BF` | `#0E9F6E` | Prognose, gestrichelt (nur Grafik) |
| `--budget` | `#F2F5FF` | `#0B1220` | Budgetlinie (die Decke) |
| `--ceiling` | `rgba(242,245,255,.07)` | `rgba(11,18,32,.06)` | Band über der Budgetlinie |
| `--over` | `#FF9A6B` | `#C2410C` | Überschritten, immer mit Symbol und Text |
| `--over-wash` | `rgba(255,154,107,.14)` | `rgba(194,65,12,.10)` | Hintergrund von Überschreitungen |
| `--warn` | `#FAB219` | `#A16207` | Warnschwelle, immer mit Symbol und Text |
| `--ok` | `#5DF0A8` | `#15803D` | Im Rahmen |
| `--error` | `#FF8F80` | `#B42318` | Fehlertext an Feldern |
| `--danger` | `#C93C3C` | `#B91C1C` | Löschen (Fläche, weißer Text) |
| `--focus` | `#9DF7CA` | `#0B8A5F` | Fokusring, 2 px, Abstand 3 px |

Geprüft (WCAG 2.2 AA): Text auf `--bg`, `--panel` und `--raised` mindestens 4,5:1; Grafikfarben mindestens 3:1 auf `--panel`.

- **Kategorien** behalten ihre Farben (in der Datenbank gespeichert, auf Farbsehschwäche geprüft): `#3987E5`, `#D95926`, `#199E70`, `#C98500`, `#D55181`, `#008300`, `#9085E9`, Einnahmen `#7AA8FF`. Eine achte Kategorie nimmt eine Farbe erneut und unterscheidet sich zusätzlich über das Muster.
- **Ecken:** Flächen 22 px (`--radius-panel`), Zellen in Flächen 14 px, Felder 12 px (`--radius-input`), Buttons und Umschalter rund (`--radius-control: 999px`).
- **Flächen:** Ein Board ist eine runde Fläche mit `overflow: hidden`; die Zellen darin trennt 1 px `--line` (Container mit `gap: 1px; background: var(--line)`), wie im Mockup.
- **Schrift:** Satoshi (variabel, selbst gehostet, siehe `pnpm fonts`). Überschriften Gewicht 900, Laufweite −0,03 em. Text 400 bis 500. Beträge, Tage und Prozent in JetBrains Mono mit `tabular-nums`, nichts anderes.
- **Größen:** Text 15 bis 17 px, Überschriften `clamp()` wie auf der Startseite; Hauptkennzahl der Übersicht bis 56 px.
- **Browser-Flächen:** Auswahl in `--primary` mit 20 % Deckkraft, Cursor und Scrollbalken aus der Palette.
- Texte in Satzschreibung, keine Großbuchstaben-Labels, keine Kicker über Überschriften.
- Status nie nur über Farbe: immer Symbol und Wort dazu, zum Beispiel „Überschritten“.

## Animationen

Bibliothek: Motion (`motion/react`). Jede Animation respektiert `prefers-reduced-motion`. Dazu `<MotionConfig reducedMotion="user">` um die App legen und CSS-Animationen in `@media (prefers-reduced-motion: reduce)` abschalten. Die öffentliche Startseite hat keine Bewegung (Entscheidung vom 27.11.2026).

**Kurven:**
- Standard: `cubic-bezier(.2,.7,.2,1)`
- Linien-Enthüllung: `cubic-bezier(.45,0,.2,1)`

| Wo | Was | Dauer | Verzögerung |
|---|---|---|---|
| Übersicht, Laden | Kopfzeile gleitet 10 px hoch und blendet ein | 550 ms | 0 |
| Übersicht, Laden | Burn-Chart wird von links nach rechts enthüllt (`clip-path: inset(0 100% 0 0 → 0)`) | 1100 ms | 200 ms |
| Übersicht, Laden | Punkt „heute“ ploppt auf (Skalierung 0,4 → 1,2 → 1) | 450 ms | 650 ms |
| Übersicht, Laden | Prognose-Endpunkt ploppt auf | 450 ms | 1100 ms |
| Übersicht, Laden | Hauptzahl „Noch … bis zum Budget“ zählt hoch (ease-out cubic) | 1100 ms | 200 ms |
| Übersicht, Laden | Budgetbalken wachsen von links (`scaleX`), gestaffelt (Überschreitung 500 ms ab +300 ms) | 800 ms | 450 ms + 50 ms × Index, höchstens 750 ms |
| Übersicht, Laden | Ringdiagramm dreht sich ein (−120° → 0°, Skalierung 0,8 → 1) | 900 ms | 300 ms |
| Übersicht, Laden | Kennzahl-Verläufe werden enthüllt | 1100 ms | 250 ms + 100 ms × Index |
| Alle Säulendiagramme, Laden | Säulen wachsen von unten (`scaleY`), gestaffelt | 700 ms | 25 bis 60 ms × Index |
| Zeitraum- oder Monatswechsel | Säulenhöhen gleiten auf die neuen Werte (Layout- oder Höhen-Transition), nicht neu aufbauen | 450 ms | 0 |
| Warnschwelle verschieben | Markierung gleitet mit | 450 ms | 0 |
| Buchung erfassen, Betrag tippen | Wirkungsbalken passt Breite an, Farbe wechselt bei Überschreitung | 450 ms | 0 |
| Buchungsliste filtern | Zeilen blenden ein und aus (`AnimatePresence`, Layout-Animation) | 250 ms | 0 |
| Hinweise auf der Übersicht | Beim Laden ohne Bewegung (sonst verschiebt sich die Seite, CLS); die Zeilen bleiben stehen | – | – |
| Seitenwechsel | Inhalt blendet über, keine Rutsch-Effekte | 200 ms | 0 |

Die ganze Lade-Sequenz der Übersicht endet nach höchstens 1,6 Sekunden (Schritt 21, geprüft in `e2e/acceptance.spec.ts`).

**Regeln:**
- Animiert wird nur, was eine Veränderung zeigt oder beim ersten Laden Orientierung gibt. Keine Endlos-Animationen und keine Hover-Effekte auf jedem Element.
- Pro Ansicht gibt es eine zusammenhängende Lade-Sequenz. Bei der Rückkehr zur Ansicht wird sie nicht wiederholt (Merker im Session-State).
- Zahlen zählen nur in der Hauptkennzahl hoch, nicht in Tabellen.
- Diagramme erhalten zusätzlich eine Tabellenansicht oder ein `aria-label` mit den Kernwerten.
