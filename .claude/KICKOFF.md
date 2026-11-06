# Prompts für Claude Code

## 1. Start-Prompt (einmal, in einem leeren Repo mit diesem Paket)

```text
Du baust den Expenses Tracker komplett: Backend und Frontend, nach den Unterlagen in diesem Repository.

Lies zuerst, in dieser Reihenfolge:
CLAUDE.md, README.md, docs/SPEC.md, docs/DATA_MODEL.md, docs/API.md, docs/DESIGN.md,
docs/mockup/README.md und danach nur die Überschriften aller Dateien in docs/steps/.

Dann:
1. Prüfe meine Umgebung: Node (LTS), pnpm (über corepack), Docker läuft, Git.
   Fehlt etwas, sag mir genau, was ich installieren muss, und warte.
2. Lege docs/PROGRESS.md an: eine Tabelle mit allen Schritten 01 bis 21 (Status: offen,
   in Arbeit, fertig) und darunter einen Abschnitt „Offene Fragen“.
3. Arbeite die Schritte der Reihe nach ab. Für jeden Schritt:
   a) Schrittdatei und die dort genannten Dokumente vollständig lesen.
   b) Einen kurzen Plan mit den Dateien, die du anlegst oder änderst, in PROGRESS.md notieren.
   c) Umsetzen, inklusive Tests.
   d) pnpm lint, pnpm typecheck und pnpm test ausführen, ab Schritt 15 auch pnpm e2e.
      Erst weitermachen, wenn alles grün ist.
   e) Jedes Akzeptanzkriterium einzeln prüfen und in PROGRESS.md abhaken.
   f) Committen mit „step NN: <kurze Beschreibung>“.
4. Halte an und warte auf mein OK nach den Schritten 03 (Login), 08 (Übersicht-Daten),
   14 (Backend fertig), 16 (erste Seite im Browser) und 21 (fertig). Zeig mir an diesen
   Punkten, was ich im Browser oder in Mailpit selbst ausprobieren kann.
5. Wenn die Spezifikation eine Frage offenlässt, die das Ergebnis spürbar ändert: frag
   mich. Kleine Entscheidungen triffst du selbst und trägst sie in docs/DECISIONS.md ein.
6. Wenn deine Sitzung zu lang wird, schließ den aktuellen Schritt sauber ab, aktualisiere
   PROGRESS.md und sag mir, dass ich mit /clear neu starten und den Weiter-Prompt nutzen soll.

Ab Schritt 15 nutzt du die Design-Skills genau wie im Abschnitt „Design-Skills“ in
CLAUDE.md beschrieben. Prüf zu Beginn von Schritt 15, welche davon installiert sind, und
sag mir, welche fehlen.

Nutze Subagents für unabhängige Recherche, etwa aktuelle Doku zu Better Auth, Prisma,
Next.js und Motion, damit dein Hauptkontext schlank bleibt. Prüf vor jeder Installation
die aktuelle Version und API einer Bibliothek, statt dich auf Erinnerungen zu verlassen.

Beginne mit dem Lesen und der Umgebungsprüfung.
```

## 2. Weiter-Prompt (nach `/clear` oder in einer neuen Sitzung)

```text
Lies CLAUDE.md und docs/PROGRESS.md. Mach beim ersten Schritt weiter, der nicht „fertig“
ist, genau nach dem Ablauf aus KICKOFF.md (Punkte 3 bis 6). Prüfe zuerst mit git status
und pnpm test, ob der letzte Stand sauber ist.
```

## 3. Prüf-Prompt (optional nach jedem Haltepunkt)

```text
Starte einen Subagent als Reviewer, der den Code noch nicht kennt. Er soll die Schritte
seit dem letzten Haltepunkt gegen ihre Akzeptanzkriterien und gegen CLAUDE.md prüfen,
besonders die Mandantentrennung, Geldbeträge in Cent, Zeitzonen und fehlende Tests.
Zeig mir seine Liste und behebe nur, was ich freigebe.
```
