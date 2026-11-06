# Entscheidungslog

Claude Code ergänzt hier jede Entscheidung, die über die Spezifikation hinausgeht. Später lässt sich das in Abschnitt 3.5 der Projektdoku übernehmen.

| Datum | Entscheidung | Alternativen | Begründung |
|---|---|---|---|
| 30.10.2026 | Next.js (App Router) für Frontend und Backend | Angular plus separates Backend, React mit Vite | Ein Projekt für beides. Motion ist die stärkste Animationsbibliothek im Web-Umfeld, und die Komponenten des Mockups lassen sich fast eins zu eins übertragen. |
| 30.10.2026 | PostgreSQL mit Prisma | MySQL, SQLite, Drizzle | Robuste Transaktionen für Abschluss und Löschen, gute Typsicherheit, verbreitet. |
| 30.10.2026 | Better Auth | Auth.js, eigene Lösung | Bestätigungsmail und Passwort-Reset sind eingebaut (QA-03, US-22). |
| 30.10.2026 | Beträge als ganze Cent | Decimal, Float | Keine Rundungsfehler, einfache Summen. |
| 06.11.2026 | Diagramme als eigenes SVG mit Motion-Animationen | Recharts, Nivo, ECharts | Die Diagrammformen und Animationen aus dem Mockup (Enthüllen, gestaffeltes Wachsen, Gleiten bei Datenwechsel) lassen sich so genau umsetzen; kleineres Bundle (QA-01). |
| 30.10.2026 | Übertrag über die Summe aller Budgets statt je Kategorie | Je Kategorie | Entspricht der Doku („positiver Restbetrag … geht in die Sparsumme“) und dem Mockup. |
| 06.11.2026 | Next.js wie dokumentiert; das leere Spring-Boot-Gerüst aus dem ersten Commit wird in Schritt 01 entfernt | Spring Boot als Backend behalten | Alle Schritte und Regeln sind auf Next.js ausgelegt. Das Gerüst enthält noch keinen Anwendungscode und bleibt in der Git-Historie erhalten. |
| 06.11.2026 | Unterlagen bleiben in `.claude/`; `docs/…` in den Unterlagen meint `.claude/docs/…` | Unterlagen ins Wurzelverzeichnis verschieben | Wunsch des Projektinhabers. |
