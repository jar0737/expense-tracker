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
| 06.11.2026 | Prisma 7.10.1 fest statt npm-Tag `latest` | 8.0.0-rc.32 | `latest` zeigt bei `prisma` auf einen Release Candidate, `@prisma/client` steht auf 7.10.1. Beide Pakete müssen zusammenpassen. |
| 06.11.2026 | TypeScript 6.0.3 statt 7 | TypeScript 7.0.2 | `typescript-eslint`, das `eslint-config-next` nutzt, verlangt TypeScript unter 6.1. |
| 06.11.2026 | ESLint 9 statt 10 | ESLint 10 | `eslint-plugin-react` aus `eslint-config-next` unterstützt nur bis ESLint 9. |
| 06.11.2026 | Silo (`pgsty/silo`, feste Version) als lokaler Dateispeicher statt MinIO | MinIO aus dem Quellcode bauen, Garage, SeaweedFS | Die offiziellen MinIO-Images sind nicht mehr abrufbar. Silo ist ein gepflegter MinIO-Fork mit gleichem S3-Protokoll und Konsole auf 9001. Betrifft nur die lokale Umgebung; der Dienst heißt in Compose weiter `minio`. |
| 06.11.2026 | pnpm über `npm install -g pnpm` statt corepack | corepack separat installieren | Auf der vorhandenen Node-Version war corepack nicht verfügbar. |
| 06.11.2026 | `cacheComponents` und `partialPrefetching` aus der Next-Vorlage nicht übernommen | Vorlagen-Standard behalten | Die App zeigt fast nur persönliche Daten, die nicht zwischengespeichert werden sollen. Ohne diese Optionen ist alles dynamisch und einfacher. |
| 06.11.2026 | `/api/health` prüft vorerst nur die Datenbank | Auch den Speicher prüfen, wie in `API.md` | Schritt 01 verlangt nur `SELECT 1`. Der Speicher-Client entsteht erst in Schritt 07. |
| 06.11.2026 | `parseEUR` lehnt negative Beträge ab; „1.234“ gilt als 1.234 € | Negative zulassen; „1.234“ als 1,234 | Beträge sind laut Datenmodell immer positiv. Der Punkt mit drei Ziffern ist im Deutschen ein Tausendertrenner. |
| 06.11.2026 | `SMTP_USER`, `SMTP_PASS` und `DATABASE_URL_TEST` sind optional, alle anderen Variablen Pflicht | Alle Pflicht | Mailpit braucht keinen Login, die Produktion keine Test-Datenbank. |
| 06.11.2026 | `onDelete: NoAction` statt `Restrict` für Kategorie-Bezüge an Buchungen; zusätzlich Beziehungen `RecurringRule`/`Template` → `Category` | `Restrict` wie im Entwurf | `Restrict` prüft sofort und kann das kaskadierende Löschen eines Nutzers abbrechen. `NoAction` prüft erst am Ende der Anweisung; eine benutzte Kategorie direkt zu löschen, bleibt verboten (Test vorhanden). Die Beziehungen standen in der Übersicht von `DATA_MODEL.md`, fehlten aber im Schema-Entwurf. |
| 06.11.2026 | Seed: zusätzliche jährliche Regel „Kfz-Versicherung“ 248,79 € im Juli | Tagestempo aus den Listen von SPEC 4 (27,30 €) | Schritt 08 verlangt 24,60 € pro Tag. Mit den Monatssummen und den Regeln aus SPEC 4 allein ergeben sich 27,30 €. Die Regel ändert keine Monatssumme und nicht die sechs Buchungen am 1. |
| 06.11.2026 | Seed: „Urlaub Portugal“ startet erst im Januar 2026, November geht zu 100 % an den Notgroschen | Beide Ziele ab November | 30 % aller Überträge ergäben 506,82 €, mehr als der Stand von 480 €; der Startbetrag wäre negativ. Mai bis September bleiben wie im Mockup. Startbeträge: 1.898,02 € und 32,58 €. |
| 06.11.2026 | Seed: Kategoriewerte folgen den Kriterien der Schritte; Lebensmittel fällt von August auf September um 37 % | Mockup-Werte (Lebensmittel −6 %, Freizeit-Tabelle 121 %/97 %) | Freizeit +18 % und Sonstiges −35 % sind Kriterien aus Schritt 08, bei den festen Monatssummen aber mit den übrigen Mockup-Prozenten nicht vereinbar. Die Auslastungstabelle in Budgets und die Veränderungsliste weichen deshalb in einzelnen Werten vom Mockup ab. |
| 06.11.2026 | Status bei Budget 0 und Ausgaben 0 ist `OK`, nicht `FULL` | Wortlaut von SPEC 3.1 (`FULL` bei spent = budget) | Eine Kategorie ohne Budget und ohne Ausgaben ist nicht „ausgeschöpft“. |
