# Prompt für Claude Code: 3D-Startseite des Expenses Trackers

## Vorbereitung (einmal, von Hand)

Lege die Datei `expenses-tracker-3d.html` ins Repo unter `docs/mockup/landing-3d.html`. Sie ist die verbindliche Vorlage: Alle Werte unten stammen aus ihr.

## Prompt zum Einfügen

```text
Baue die öffentliche Startseite des Expenses Trackers als Route `/` nach der Vorlage
docs/mockup/landing-3d.html. Ziel: Sie sieht exakt so aus und bewegt sich exakt so wie
die Vorlage. Lies die Vorlage vollständig, bevor du anfängst, und übernimm jeden Wert
(Farben, Abstände, Schriftgrößen, Zeiten, 3D-Parameter, Texte) unverändert. Wenn diese
Anleitung und die Vorlage sich widersprechen, gilt die Vorlage.

## Rahmen
- Next.js App Router, TypeScript. Die Startseite ist öffentlich (ohne Login).
  Angemeldete Nutzer, die `/` öffnen, werden zur Übersicht weitergeleitet.
- Die Startseite hat ihr eigenes Design (dunkles Nachtblau, Mint, Glasflächen,
  runde Ecken, Satoshi). Lege ihre Tokens unter `.landing` an, nicht global. Die
  App-Seiten behalten docs/DESIGN.md. Frag mich, bevor du die App auf diesen Look
  umstellst.
- Abhängigkeiten per npm: three (Version 0.160.x, wie in der Vorlage, damit
  EffectComposer, UnrealBloomPass, OutputPass und TubeGeometry gleich arbeiten) und
  lenis (1.1.x). Kein CDN, keine Importmap.
- Schriften: Satoshi (400, 500, 700, 900) von Fontshare und JetBrains Mono (400, 500).
  Satoshi lokal einbinden mit next/font/local; prüf vorher die Lizenz von Fontshare und
  notiere sie in docs/DECISIONS.md. JetBrains Mono über next/font/google.

## Aufbau (Komponenten)
- `src/app/(public)/page.tsx`: Seite mit allen Abschnitten als Server Component.
- `src/components/landing/MonthScene.tsx`: Client Component für die 3D-Szene,
  per `next/dynamic` mit `ssr: false` geladen. Fester Canvas hinter allem
  (`position: fixed; inset: 0; pointer-events: none; z-index: 0`).
- `src/components/landing/Reveal.tsx`: IntersectionObserver-Reveal (threshold 0.15,
  rootMargin "0px 0px -8% 0px"), Verzögerung per `--rd`, einmalig.
- `src/components/landing/LoginDialog.tsx`: natives `<dialog>` wie in der Vorlage,
  angebunden an Better Auth (Schritt 03): E-Mail und Passwort anmelden, Fehler am
  Feld, „Passwort vergessen?“ führt zum Reset-Ablauf.
- `src/components/landing/SignupForm.tsx`: Formular im Schlussabschnitt, registriert
  über Better Auth und zeigt danach „Wir haben dir eine Bestätigungsmail geschickt.“
- `src/components/landing/SmoothScroll.tsx`: Lenis (duration 1.15, smoothWheel true),
  nicht bei prefers-reduced-motion; Anker-Links scrollen mit offset -24.

## Inhalt (Texte exakt aus der Vorlage)
1. Hero mit Nav (Wortmarke mit drei Säulen, Links Funktionen, Prognose, Konto,
   Ghost-Button Anmelden), Überschrift, Satz, Buttons „Konto erstellen“ und
   „Anmelden“, Bildunterschrift mit Legende.
2. „Vier Dinge, die die App für dich rechnet.“ mit vier Einträgen in einer Glasfläche.
3. „Die Linie zeigt, wann das Budget reißt.“ in Glasfläche, daneben „Budgets im
   Oktober“ mit fünf Balken (scaleX-Animation, Verzögerung 0 bis 360 ms), darunter vier
   Fakten-Kacheln.
4. „Fang mit diesem Monat an.“ mit Registrierung, danach der Footer.
Reveal-Verzögerungen wie in der Vorlage: Hero 80, 220, 360, 520 ms.

## 3D-Szene (exakt übernehmen)
- Renderer: antialias, PixelRatio höchstens 1.75, ACESFilmic, Exposure 1.05.
  Hintergrund und Nebel (FogExp2, Dichte 0.028) aus den Tokens --c-bg und --c-fog.
  Kamera: Perspektive, FOV 42, near 0.1, far 400.
- Alle Farben der Szene kommen aus den Tokens --c3-* (per getComputedStyle gelesen).
- Daten: Beispielmonat Oktober. Tage 1 bis 12 aus der Vorlage (1088.98, 49.60, …,
  64.30), Tage 13 bis 31 aus dem wobble-Array, normiert auf 24.6 × 19.
  TODAY 12, BUDGET 2100, MAXY 9, MAXC 2400, Abstand 1, x = (Tag − 16).
- Licht: Ambient 0.35; Directional 1.1 bei (−8, 14, 10); PointLight am Heute-Strahl
  (Intensität 8, Reichweite 12, Decay 1.8) bei (x12, 3, 2).
- Boden: GridHelper 80×80, Opazität 0.55.
- Säulen: Box 0.62 × 1 × 0.62, Ursprung unten, z = 1.2, Höhe = min(Betrag, 150) / 150 ×
  6.2 (mindestens 0.08). Tag 1 = Fixkosten-Material (emissive 0.08), Tage 2 bis 12 =
  aktiv (emissive 0.4, roughness 0.35, metalness 0.1), ab Tag 13 = Prognose
  (transparent, Opazität 0.38, emissive 0.35).
- Ausgabenlinie: TubeGeometry über CatmullRom (centripetal) durch die kumulierten
  Werte der Tage 1 bis 12, z = −1.4, Radius 0.075, 240 Segmente.
- Prognose: 26 Strichstücke von Tag 12 bis 31, Länge 0.55 je Abschnitt, Radius 0.05;
  oberhalb der Budgethöhe in --c3-budget, sonst --c3-ribbon mit Opazität 0.55.
- Budgetdecke: Ebene 34 × 7, waagrecht in Budgethöhe, z = −0.6, Opazität 0.06,
  DoubleSide; Kanten als Box 34 × 0.04 × 0.04 bei z = 2.9 und z = −4.1 (Opazität 0.4).
- Heute: Zylinder Radius 0.025, Höhe 16, Mitte y = 8, Opazität 0.55; Ring 0.55 bis
  0.62 am Boden, pulsiert (Skalierung 1 bis 3.2, Periode 1/0.6 s, Opazität 0.6 → 0).
- Staub: 520 Punkte in 60 × 22 × 40 (z verschoben um −6), Größe 0.06, Opazität 0.6,
  additiv, leichte Sinus-Drift.
- Nachbearbeitung: RenderPass, UnrealBloomPass (Stärke 0.6, Radius 0.45, Schwelle
  0.42), OutputPass.

## Bewegung (exakt übernehmen)
- Einstieg über 2.4 s: Säulen wachsen nacheinander (Start 0.25 s + Tag × 0.045 s,
  Dauer 0.7 s, easeOutCubic), Linie zeichnet sich per drawRange (Start 0.5 s, Dauer
  1.3 s), Prognose-Striche ab 1.7 s im Abstand von 0.03 s. Kamera kommt dabei von
  unten und hinten (y − 3.5, z + 6, easeOutCubic).
- Scroll-Kamera, gedämpft: Fortschritt p = scrollY / (scrollHeight − innerHeight),
  curP folgt mit dt × 4.5, Kamera mit dt × 3.2, dt höchstens 0.05.
  Keyframes (smoothstep zwischen den Punkten):
  p 0.00: pos (−14, 4.6, 19), Blick (−8.5, 3.6, 0)
  p 0.33: pos (−20, 10.5, 18), Blick (−9, 3.4, 0)
  p 0.66: pos (−4, 9.5, 21), Blick (−9, 5.4, −1)
  p 1.00: pos (0, 27, 9.5), Blick (0, 0.5, 0)
  Position mal Faktor: Seitenverhältnis < 1 → 1.55, < 1.4 → 1.2, sonst 1.
- Bei prefers-reduced-motion: kein Einstieg, keine Dämpfung, kein Puls, kein Lenis,
  keine Reveals; die Szene steht und folgt nur dem Scrollen.
- Pause, wenn der Tab verborgen ist. Bei Unmount alles aufräumen (Renderer, Composer,
  Geometrien, Materialien, Listener, rAF).
- Ohne WebGL: Canvas weglassen, Seite bleibt vollständig nutzbar.

## Qualität
- Lighthouse mobil: LCP unter 2 s (QA-01). Die Szene lädt nach dem ersten Text
  (dynamic import); Text und Buttons sind sofort da.
- Tastatur, Fokus sichtbar, Dialog mit Esc schließbar, 390 px ohne waagrechtes Scrollen.
- Playwright-Test: Screenshots bei 1440 × 900 und 390 × 844 an den Scrollpositionen
  0, 0.33, 0.66 und 1; neben die Vorlage legen (docs/mockup/landing-3d.html über
  einen lokalen Server öffnen) und Abweichungen beheben, bis Aufbau, Farben, Schrift
  und Kamerablick übereinstimmen.
- Danach Impeccable: /impeccable audit und /impeccable polish für die Startseite,
  ohne Werte der Vorlage zu ändern.

Fang mit dem Lesen der Vorlage an und zeig mir einen kurzen Plan mit den Dateien,
bevor du baust.
```
