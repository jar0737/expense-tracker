# Mockup v2 „Pegel“

Vorschlag für ein neues Design. Das bisherige Mockup (`../mockup/`) und `../DESIGN.md` gelten, bis dieser Vorschlag freigegeben ist.

**Ansehen:** `index.html` im Browser öffnen (Doppelklick genügt, kein Server nötig). Alle neun Seiten sind klickbar, hell und dunkel, ab 320 px.

## Idee

Das Budget ist ein Behälter, die Ausgaben sind das Wasser, 100 % ist die Linie. Was darüber steigt, ist korallenrot. Diese eine Regel gilt in jedem Diagramm: Verlauf, Säulen, Balken, Füllstände.

## Farben

| Rolle | Name | Farbwinkel (HSL) | Wert dunkel | Aufgabe |
|---|---|---|---|---|
| Basis 1 | Petrol | 190° | `#0b282d` bis `#5c8c95` | Grund, Flächen, Linien |
| Basis 2 | Gischt | 170° | `#9ee5d9` | Daten im Plan, Hauptaktion, Auswahl |
| Gegenfarbe | Koralle | 10° (genau gegenüber von Petrol) | `#ff6f52` | Nur: außerhalb des Plans, Warnung, Löschen |

Im hellen Design tauschen Petrol und Gischt die Rollen. Alle Werte stehen als Variablen oben in `css/base.css`. Textkontrast: mindestens 4,5:1 in beiden Designs.

Kategorien haben keine eigenen Farben mehr, sondern ein Symbol und ihren Namen.

## Schrift

Sofia Sans (Text) und Sofia Sans Extra Condensed (Überschriften, Beträge), beide selbst gehostet in `fonts/`. Symbole: Lucide.

## Bewegung

Grundregeln: kurze Zeiten, kräftige Ease-out-Kurven, Bewegung nur bei Zustandswechsel, alles unterbrechbar, Rückweg schneller als Hinweg.

| Wo | Was | Dauer |
|---|---|---|
| Füllstand | Pegel an einer Feder, Oberfläche als Wellengleichung, kommt immer flach zur Ruhe. Reagiert auf Monatswechsel, Betragseingabe, Budgetänderung und den Mauszeiger | bis ca. 2 s |
| Übersicht, erster Besuch | Verlauf zeichnet sich, heutiger Punkt und Prognose erscheinen, Behälter füllen sich gestaffelt | 1,1 s |
| Beträge | Ziffern rollen einzeln, von rechts zugeordnet | 640 ms |
| Verlauf | Ziehen, Zeigen oder Pfeiltasten: Hauptzahl folgt dem Tag | sofort |
| Umschalter | Auswahl als beschnittene Ebene, Text und Grund wechseln gemeinsam | 220 ms |
| Navigation | Markierung gleitet, Seiten blenden über | 320 / 180 ms |
| Hinweise, Meldungen | Stapel, der sich auffächert; Meldungen lassen sich wegwischen | 320 / 400 ms |
| Schublade (Handy, Bearbeiten) | Fährt hoch, lässt sich mit Schwung nach unten ziehen | 460 / 260 ms |
| Löschen | Gedrückt halten, Füllung läuft durch; Loslassen bricht ab | 1,4 s / 200 ms |
| Prognose | Zeitraum zoomt stufenlos, Säulen gleiten | 520 / 450 ms |
| Buchungsliste | Zeilen gleiten an ihren neuen Platz | 260 ms |
| Hell / Dunkel | Kreisförmige Enthüllung vom Schalter aus | 520 ms |
| Tasten, Knöpfe | Drücken skaliert auf 0,97 | 120 ms |

Mit `prefers-reduced-motion` entfällt jede räumliche Bewegung, die Zustände bleiben sichtbar.

## Dateien

| Datei | Inhalt |
|---|---|
| `css/base.css`, `css/parts.css` | Variablen, Bausteine, Seitenteile |
| `js/core.js` | Demodaten und gemeinsame Bausteine |
| `js/tank.js` | Füllstand mit Wellensimulation |
| `js/charts.js` | Diagramme als SVG |
| `js/pages-a.js`, `js/pages-b.js` | Die Seiten |
| `js/app.js` | Navigation, Design-Umschaltung, Schublade |

## Vor der Übernahme zu entscheiden

1. `Category` hat im Datenmodell ein Feld `color`, aber kein Symbol. Für dieses Design braucht es `icon` (oder `color` wird umgewidmet).
2. Regel „Ecken überall 0“ und „Keine Hover-Effekte“ aus `DESIGN.md` gelten hier nicht mehr.
3. Das Ringdiagramm wird zur Flächenkarte, die drei Kennzahl-Kacheln werden zu einer Rechnung mit Zwölf-Monats-Diagramm.
4. Die Handy-Leiste hat „Mehr“ statt „Konto“, damit auch Budgets, Auswertung und Sparziele erreichbar sind.
5. Die Anteile je Kategorie für September sind ergänzt, damit der Monatswechsel funktioniert. Ihre Summe stimmt mit 1.787,60 € überein.
