# Mockup (Referenz)

Die Dateien hier sind die Screens aus dem Design-Canvas „Expenses Tracker Mockup“. Sie sind die visuelle Vorlage für das Frontend, kein Code zum Übernehmen.

## Format

Jede Datei ist eine `.dc.html`, ein Komponentenformat des Design-Canvas. Sie lässt sich nicht direkt im Browser öffnen, ist aber gut lesbar:

- **Markup** im `<x-dc>`-Block: Layout, Abstände, Farben (Inline-Styles) und alle Texte.
- **`{{name}}`** ist ein Platzhalter. Die Werte berechnet `renderVals()` im `<script type="text/x-dc">` am Ende der Datei. Dort stehen auch die Demodaten und kleine Rechenregeln, etwa für Diagrammpfade.
- **`<sc-for>`** ist eine Schleife, **`<sc-if>`** eine Bedingung.
- **`<dc-import name="Sidebar">`** bindet die Navigation aus `Sidebar.dc.html` ein.
- **Animationen** stehen als CSS-Klassen (`a-rise`, `a-gx`, `a-gy`, `a-wipe`, `a-pop`, `a-ring`) im `<style>`-Block. Die Verzögerungen sind als `animation-delay` an den Elementen gesetzt. Die verbindliche Tabelle steht in `docs/DESIGN.md`.

## Zuordnung

| Datei | Seite im Frontend |
|---|---|
| `Main.dc.html` | `/` Übersicht |
| `Buchungen.dc.html` | `/buchungen` |
| `Erfassen.dc.html` | `/erfassen` |
| `Budgets.dc.html` | `/budgets` |
| `Auswertung.dc.html` | `/auswertung` |
| `Prognose.dc.html` | `/prognose` |
| `Sparziele.dc.html` | `/sparziele` |
| `Konto.dc.html` | `/konto` |
| `Login.dc.html` | `/anmelden` und `/registrieren` |
| `M_Uebersicht.dc.html` | `/` auf dem Handy (unter 768 px) |
| `M_Erfassen.dc.html` | `/erfassen` auf dem Handy |
| `Sidebar.dc.html` | Navigation (Desktop) |
| `landing-3d.html` | Öffentliche Startseite (normales HTML, im Browser öffnen). Abweichend von der Vorlage ohne Bewegung, siehe `DECISIONS.md` vom 27.11.2026. Die Bauanleitung steht in `PROMPT-landing-3d.md` |

Übernimm Layout, Hierarchie, Texte, Farben und Diagrammformen möglichst genau. Die Zahlen im Mockup sind die Seed-Daten; im Frontend kommen sie aus der API.
