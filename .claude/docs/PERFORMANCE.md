# Performance

Ziel aus Schritt 14 (QA-01): Jeder Lese-Endpunkt antwortet lokal mit den Seed-Daten unter 200 ms. Gemessen wird das 95. Perzentil (p95).

## Messen

```
pnpm db:seed                               # Demo-Nutzer mit den Seed-Daten
pnpm bench                                 # im Prozess, mit Abfragen, DB-Zeit und EXPLAIN
pnpm build && pnpm start                   # in einem zweiten Terminal
pnpm bench --url http://localhost:3000     # über HTTP gegen den Produktions-Build
```

- `scripts/bench.ts` meldet sich als Demo-Nutzer an und ruft jeden Lese-Endpunkt 3-mal zum Aufwärmen und 20-mal gemessen auf. Gemessen wird bis zum vollständig gelesenen Body.
- Jede Route-Datei mit `GET` muss in der Liste des Skripts stehen, sonst bricht es ab. So werden neue Lese-Endpunkte nicht vergessen.
- Im Prozess zeichnet das Skript jede SQL-Abfrage auf (Anzahl und Datenbankzeit je Aufruf). Danach läuft für jede Abfrage `EXPLAIN` mit `enable_seqscan = off`. Bleibt ein `Seq Scan` im Plan, gibt es für diese Abfrage keinen passenden Index. Ohne diese Einstellung würde Postgres bei den kleinen Seed-Tabellen ohnehin überall sequenziell lesen.
- Exit-Code 1, wenn ein p95 bei 200 ms oder darüber liegt oder eine Abfrage keinen Index findet.
- Die Spalte „DB-Zeit“ ist die Summe aller Abfragen eines Aufrufs. Parallel laufende Abfragen zählen einzeln, deshalb kann sie über der Antwortzeit liegen.
- Der Dashboard-Aufruf holt nach Schritt 09 fällige Monatsabschlüsse und wiederkehrende Buchungen des Nutzers nach. Gegen die Entwicklungsdatenbank mit dem echten Datum schreibt der erste Aufruf deshalb Daten; die Aufwärm-Aufrufe fangen das ab.

## Umgebung der Messung (27.11.2026)

Windows 11, Node 26.13, Postgres 18 in Docker Desktop, Seed-Daten frisch eingespielt, Abfragen mit `month=2026-10`.

## Ergebnisse

Alle Zeiten in ms.

| Endpunkt | vorher Median | vorher p95 | im Prozess Median | im Prozess p95 | HTTP Median | HTTP p95 | Abfragen |
|---|---:|---:|---:|---:|---:|---:|---:|
| `/api/health` | 3.8 | 5.9 | 3.8 | 5.5 | 6.3 | 7.7 | 1 |
| `/api/auth/get-session` | 5.8 | 7.9 | 5.1 | 6.5 | 8.6 | 10.5 | 2 |
| `/api/me` | 8.5 | 21.1 | 7.7 | 9.5 | 11.2 | 41.1 | 4 |
| `/api/dashboard` | 117.5 | 175.3 | 46.0 | 53.4 | 56.5 | 147.5 | 31 |
| `/api/transactions?month=…` | 9.2 | 11.4 | 9.7 | 14.7 | 16.3 | 33.0 | 6 |
| `/api/transactions?…&categoryId=…` | 10.7 | 18.3 | 8.6 | 13.8 | 12.7 | 14.1 | 6 |
| `/api/transactions?q=rewe` | 11.2 | 13.7 | 9.7 | 10.2 | 12.9 | 14.2 | 6 |
| `/api/transactions?limit=100` | 12.4 | 22.2 | 11.4 | 13.5 | 17.5 | 60.5 | 6 |
| `/api/transactions/summary` | 6.4 | 7.7 | 5.8 | 7.5 | 8.9 | 9.8 | 3 |
| `/api/categories` | 7.2 | 11.2 | 8.2 | 59.8 | 9.3 | 13.6 | 4 |
| `/api/budgets/2026-10` | 6.9 | 8.2 | 7.2 | 17.0 | 9.9 | 13.3 | 6 |
| `/api/budgets/history?months=12` | 6.7 | 9.0 | 7.0 | 7.9 | 10.3 | 17.6 | 5 |
| `/api/recurring` | 7.1 | 17.8 | 7.4 | 9.5 | 10.3 | 12.2 | 4 |
| `/api/templates` | 6.3 | 7.8 | 6.4 | 7.8 | 8.7 | 10.8 | 4 |
| `/api/receipts/:id/url` | 6.5 | 8.1 | 7.3 | 25.4 | 9.4 | 16.4 | 3 |
| `/api/analytics/months?count=12` | 7.9 | 11.3 | 7.5 | 8.3 | 9.6 | 14.8 | 6 |
| `/api/analytics/daily` | 5.3 | 7.2 | 5.7 | 6.7 | 9.2 | 12.2 | 3 |
| `/api/analytics/weekdays` | 5.5 | 6.3 | 6.0 | 6.6 | 8.7 | 11.2 | 3 |
| `/api/analytics/category-change` | 5.6 | 6.9 | 6.3 | 7.4 | 8.6 | 9.4 | 4 |
| `/api/goals` | 88.7 | **251.9** | 30.7 | 59.1 | 38.2 | 54.3 | 12 |
| `/api/goals/transfers?months=12` | 8.1 | 11.2 | 11.7 | 38.4 | 11.8 | 13.9 | 5 |
| `/api/forecast?months=12` | **223.0** | **318.2** | 59.2 | 99.5 | 99.7 | 150.3 | 13 |
| `/api/recommendations` | 10.3 | 15.2 | 10.3 | 11.1 | 11.1 | 13.3 | 7 |
| `/api/alerts` | 7.7 | 9.2 | 6.7 | 7.1 | 12.0 | 23.2 | 4 |

„vorher“: im Prozess, vor der Korrektur unten. Einzelne hohe p95-Werte bei schnellen Endpunkten (etwa `/api/categories` 59,8 ms) sind Ausreißer einzelner Läufe; in den anderen Läufen lagen sie bei 10 bis 15 ms.

Am knappsten sind Dashboard und Prognose über HTTP mit rund 150 ms im p95.

## Gefunden und behoben

**Wiederkehrende Termine wurden jedes Mal ab dem Start gezählt.** `occurrences()` und `nextOccurrenceAfter()` in `src/server/domain/recurrence.ts` liefen für jede Anfrage alle Termine einer Regel ab ihrem Startdatum durch, mit einer Zeitzonen-Umrechnung je Schritt. Die Prognose fragt das für jede Regel, jeden Monat und jede Kategorie ab. Im CPU-Profil lagen 60 % der Zeit in `tzOffset` von `@date-fns/tz`. Je älter eine Regel, desto langsamer: eine wöchentliche Regel seit 1996 brauchte für 240 Monate 8 Sekunden.

Jetzt springt die Zählung direkt zum ersten Termin, der den Zeitraum erreichen kann. Weil jeder Termin nur aus Start und Nummer berechnet wird, ändern sich die Ergebnisse nicht. Ein Test vergleicht das mit dem schrittweisen Zählen für alle Rhythmen, Monatsenden, Schaltjahre, Zeitumstellungen, Enddaten und Pausen, ein zweiter begrenzt die Laufzeit. Ergebnis: Prognose 223 → 59 ms, Dashboard 118 → 46 ms, Sparziele 89 → 31 ms (Median, im Prozess).

## Indizes (EXPLAIN)

60 verschiedene Abfragen geprüft. Zwei hatten keinen passenden Index; beide wurden mit der Migration `20261127152901_add_goal_and_transfer_indexes` ergänzt:

| Tabelle | Abfrage | Neuer Index |
|---|---|---|
| `SavingsGoal` | aktive Ziele eines Nutzers (`userId`, `archivedAt IS NULL`) | `(userId, archivedAt)` |
| `SavingsTransfer` | Überträge eines Monatsabschlusses (`monthCloseId`) | `(monthCloseId)` |

Danach kann jede Abfrage einen Index nutzen, auch die Suche `q`: Ihr Textvergleich läuft nur über die Buchungen eines Nutzers, die ein Index auf `userId` vorab eingrenzt. Ein Volltext- oder Trigramm-Index lohnt sich erst bei deutlich mehr Buchungen je Nutzer.

## Frontend (Schritt 21, 18.12.2026)

Ziel QA-01: Largest Contentful Paint unter 2 s (Lighthouse mobil, gedrosselt) für `/` und `/erfassen`, JavaScript der Startseite unter 200 kB (gzip, ohne Schriften).

**Messen:** `pnpm build && pnpm start`, dann Lighthouse 13.8.0 über die Node-API (Formfaktor mobil, `throttlingMethod: simulate`, Standard-Drosselung: 4-fach langsamere CPU, langsames 4G). Für angemeldete Seiten bekommt Chrome das Session-Cookie des Demo-Nutzers vorher über das DevTools-Protokoll (`Storage.setCookies`) und Lighthouse läuft mit `disableStorageReset`; `--extra-headers` mit `Cookie` ignoriert Chrome. Die Startseite ohne Cookie. Je Seite drei Läufe.

| Seite | Score | LCP | FCP | TBT | CLS |
|---|---:|---:|---:|---:|---:|
| `/` | 0,98–0,99 | 0,9 s | 0,9 s | 110–160 ms | 0 |
| `/erfassen` | 0,98 | 0,6–0,8 s | 0,6–0,8 s | 150–160 ms | 0 |
| `/uebersicht` | 0,95–0,98 | 0,8 s | 0,8 s | 180–250 ms | 0 |

**JavaScript der Startseite:** 8 Dateien, zusammen 178,8 kB gzip (gemessen mit `curl` und `Accept-Encoding: gzip` gegen den Produktions-Build). Das Standbild der 3D-Szene: 49 kB (breit), 34 kB (mittel), 18 kB (Handy).

**Gefunden und behoben:**

- Startseite: `Providers` im Root-Layout luden TanStack Query und Motion auch dort (205,4 kB). Jetzt nur in den Layouts, die sie brauchen.
- Übersicht: `loading.tsx` streamte zuerst ein Skelett; React zeigt den nachgeladenen Inhalt gebündelt erst nach etwa 300 ms, Lighthouse rechnete daraus LCP 3,9 s. Ohne `loading.tsx`: 0,8 s.
- Übersicht auf dem Handy: Die Hinweis-Leiste fuhr beim Laden auf und verschob die Seite (CLS 0,15). Jetzt ohne Bewegung.
- Die Startseite rendert die 3D-Szene nicht im Browser, sondern zeigt ein Standbild (siehe `DECISIONS.md`); three.js hätte allein rund 170 kB gzip gebracht.

