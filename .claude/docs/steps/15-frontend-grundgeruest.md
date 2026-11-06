# Schritt 15: Frontend-Grundgerüst

**Ziel:** Design-System, App-Rahmen mit Navigation, Datenzugriff, Diagramm-Bausteine und die Seiten zum Anmelden und Registrieren.

**Lies zuerst:**
- `docs/DESIGN.md` (komplett)
- `docs/mockup/README.md`, `docs/mockup/Sidebar.dc.html`, `docs/mockup/Login.dc.html`, `docs/mockup/M_Uebersicht.dc.html` (Tab-Leiste)
- Abschnitt „Frontend“ in `CLAUDE.md`

## Aufgaben

0. **Design-Skills vorbereiten:**
   - Prüfen, welche Skills aus CLAUDE.md installiert sind; fehlende melden.
   - `/impeccable init` mit dem Produktkontext aus SPEC.md und DESIGN.md ausführen.
1. **Tokens:** Die Farben aus `DESIGN.md` als CSS-Variablen in `src/app/globals.css` anlegen und in Tailwind als Theme-Werte verfügbar machen. Hell- und Dunkel-Variante umschalten über `data-theme` auf `<html>`; die Werte für Hell stehen ebenfalls in `DESIGN.md`. Archivo über `next/font/google` mit Breiten-Achse laden. Ecken überall 0.
2. **UI-Bausteine** in `src/components/ui/`, jeweils mit sichtbarem Fokus und mindestens 44 px Klickfläche:
   - `Button` (primär, sekundär, Gefahr), `IconButton` (mit Pflicht-`aria-label`)
   - `Field` und `Input`, `Select`, `Textarea`, `MoneyInput` (deutsches Format, nutzt `parseEUR`)
   - `Segmented` (Umschalter wie „3 Monate | 6 Monate“), `Switch`, `Range`
   - `Board` und `Cell` (Flächen mit 1-px-Trennlinien wie im Mockup)
   - `StatusLabel` (Symbol plus Wort, nie nur Farbe), `Money` (formatiert Cent), `CategorySwatch`
   - `Dialog` (fokussiert, mit Esc schließbar), `Toast` für Bestätigungen wie „Buchung gespeichert“
3. **Diagramm-Bausteine** in `src/components/charts/`, als eigenes SVG. Hilfsbibliotheken wie `d3-scale` und `d3-shape` sind erlaubt, Diagramm-Komplettpakete nicht.
   - `BurnChart`: Linie, Fläche, Plan-Tempo, Budgetlinie, Prognose; Fadenkreuz mit Tooltip bei Hover und Tastatur
   - `ColumnChart`: Säulen mit optionaler Budgetlinie, Spanne als Whisker, Tooltip je Säule
   - `BulletBar`: Fortschrittsbalken mit Budget- und Schwellen-Markierung und schraffierter Überschreitung
   - `Ring`: Ringdiagramm mit 2-px-Lücken
   - `HeatGrid`: Kalender und Farbtabelle, einfarbige Skala
   - `Sparkline`
   - `FanChart`: Linie mit Spanne und Ziellinie

   Jedes Diagramm bekommt ein `aria-label` mit den Kernwerten und eine ausklappbare Tabellenansicht. Die Animationen aus `DESIGN.md` sind eingebaut und lassen sich per Prop abschalten.
4. **App-Rahmen:**
   - Route-Gruppen `(auth)` und `(app)`. Middleware leitet ohne Session nach `/anmelden` um.
   - Auf dem Desktop links die Navigation nach `Sidebar.dc.html` (aktiver Punkt mit blauem Balken). Unter 768 px statt dessen die untere Tab-Leiste nach `M_Uebersicht.dc.html` mit dem mittleren „+“-Button.
   - `<MotionConfig reducedMotion="user">` um die App.
5. **Datenzugriff:**
   - TanStack Query mit einem typisierten Client `src/lib/api.ts`. Die Typen werden aus den Zod-Schemas des Backends abgeleitet, nicht doppelt geschrieben.
   - Fehler im Standardformat werden als deutsche Meldung angezeigt.
   - 401 leitet zum Login, 403 `EMAIL_NOT_VERIFIED` zur Seite „E-Mail bestätigen“.
6. **Seiten für Login:**
   - `/anmelden` und `/registrieren` mit Tab-Umschalter wie im Mockup, links die Botschaft mit dem Beispiel-Diagramm
   - `/email-bestaetigen` (Hinweis plus „Mail erneut senden“)
   - `/passwort-vergessen` und `/passwort-zuruecksetzen`
   - Feldfehler erscheinen direkt am Feld; Passwortstärke wie im Mockup

## Akzeptanzkriterien

- [ ] Registrieren, Mail in Mailpit öffnen, bestätigen und anmelden funktioniert komplett im Browser.
- [ ] Die Navigation sieht aus wie `Sidebar.dc.html`; bei 390 px Breite erscheint die Tab-Leiste, und es gibt keinen waagrechten Scrollbalken.
- [ ] Eine Demo-Seite `/dev/komponenten` (nur im Dev-Modus) zeigt alle UI- und Diagramm-Bausteine mit Beispieldaten.
- [ ] Mit „Bewegung reduzieren“ im System laufen keine Animationen.
- [ ] Alle Bausteine lassen sich mit der Tastatur bedienen.

## Tests

- Vitest mit Testing Library für `MoneyInput`, `Segmented`, `Dialog` (Fokusfalle) und die Pfadberechnung der Diagramme.
- Playwright einrichten (`pnpm e2e`): Registrierung bis Login als erster End-to-End-Test.
