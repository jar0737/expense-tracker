# API

REST über Next.js Route Handlers unter `/api`. Alles außer `/api/auth/*` und `/api/health` braucht eine Session. Anfragen und Antworten sind JSON, Beträge in Cent, Monate als `"YYYY-MM"` und Daten als `"YYYY-MM-DD"`.

Die Antworten sind auf das Mockup zugeschnitten: jede Ansicht soll mit einem einzigen Aufruf auskommen.

Diese Datei ist der Überblick. Alle Felder, Typen und Status-Codes stehen in `openapi.yaml`, erzeugt aus den Zod-Schemas in `src/lib/api/` (`pnpm openapi`); ein Vertragstest prüft die echten Antworten dagegen.

## Allgemein

- Fehlerformat: `{ "error": { "code": "NOT_FOUND", "message": "Buchung nicht gefunden." } }`
- Status-Codes:
  - 400 ungültige Eingabe
  - 401 nicht angemeldet
  - 403 E-Mail nicht bestätigt
  - 404 nicht gefunden, auch bei fremden Daten
  - 409 Konflikt
  - 413 Datei zu groß
  - 429 zu viele Anfragen
- Listen sind paginiert: `?cursor=…&limit=50`, Antwort `{ items: [...], nextCursor: string | null }`.

## Konto und Login (Better Auth)

| Methode | Pfad | Zweck |
|---|---|---|
| * | `/api/auth/*` | Registrieren, Anmelden, Abmelden, E-Mail bestätigen, Passwort zurücksetzen (Better Auth) |
| GET | `/api/me` | Profil und Einstellungen |
| PATCH | `/api/me` | `firstName`, `lastName`, `accountNotes`; leerer Text löscht den Wert |
| PATCH | `/api/me/settings` | `theme`, `showHelp`, `warnThresholdPct`, Anomalie-Einstellungen, `monthlyTotalCents` |
| POST | `/api/me/export` | DSGVO-Datenexport als JSON-Datei, Belege als Links (24 Stunden); höchstens 5 pro Stunde |
| DELETE | `/api/me` | Konto löschen; Body `{ "confirm": "LÖSCHEN", "password": "…" }` |

## Kategorien und Budgets

| Methode | Pfad | Zweck |
|---|---|---|
| GET | `/api/categories?kind=EXPENSE` | Liste ohne archivierte, mit dem aktuellen Budget |
| POST | `/api/categories` | `{ name, color, kind, budgetCents? }` |
| PATCH | `/api/categories/:id` | `{ name?, color?, sortOrder? }` |
| DELETE | `/api/categories/:id?moveTo=:otherId` | Löschen. Mit Buchungen, Regeln oder Vorlagen ist `moveTo` Pflicht, sonst 409 `CATEGORY_IN_USE` mit `{ details: { transactionCount, ruleCount, templateCount } }` |
| PUT | `/api/budgets/:month` | `{ items: [{ categoryId, amountCents }] }`, gilt ab diesem Monat |
| GET | `/api/budgets/:month` | Budget, Ausgaben, Auslastung und Status je Kategorie (Ansicht „Budgets“) |
| GET | `/api/budgets/history?months=6` | Auslastung je Kategorie und Monat (Farbtabelle) |

## Buchungen

| Methode | Pfad | Zweck |
|---|---|---|
| GET | `/api/transactions?month=&categoryId=&type=&q=&recurring=&cursor=&limit=` | Suche und Filter (US-07, US-08) |
| POST | `/api/transactions` | Einzelbuchung, siehe unten |
| POST | `/api/transactions/bulk` | Monatserfassung: `{ items: [...] }` mit bis zu 100 Einträgen, ganz oder gar nicht |
| PATCH | `/api/transactions/:id` | Ändern; im abgeschlossenen Monat mit `warning: "MONTH_CLOSED"` |
| DELETE | `/api/transactions/:id` | Löschen; Antwort 200, im abgeschlossenen Monat mit `warning: "MONTH_CLOSED"` |
| GET | `/api/transactions/summary?month=` | Anzahl, Einnahmen, Ausgaben, Saldo und Ausgaben pro Tag (Kopf der Buchungsliste) |

Beispiel `POST /api/transactions`:

```json
{ "type": "EXPENSE", "amountCents": 2450, "date": "2026-10-12", "description": "Kinokarten",
  "categoryId": "cat_freizeit", "note": null,
  "recurring": { "frequency": "MONTHLY" } }
```

Ist `recurring` gesetzt, entsteht eine `RecurringRule`, und die erste Buchung wird sofort angelegt.

Die Antwort enthält die Buchung und gleich die Wirkung auf das Budget. Damit kann das Frontend den Budgetbalken sofort animieren:

```json
{ "transaction": { "...": "..." },
  "budgetImpact": { "categoryId": "cat_freizeit", "spentCents": 25600, "budgetCents": 20000,
                    "utilizationPct": 128, "status": "OVER" },
  "alerts": [ { "kind": "BUDGET_EXCEEDED", "...": "..." } ] }
```

## Wiederkehrend und Vorlagen

| Methode | Pfad | Zweck |
|---|---|---|
| GET/POST | `/api/recurring` | Regeln auflisten oder anlegen |
| PATCH/DELETE | `/api/recurring/:id` | Ändern, pausieren (`paused: true/false`) oder löschen; bereits erzeugte Buchungen bleiben |
| GET/POST | `/api/templates` | Vorlagen, sortiert nach `useCount` |
| PATCH/DELETE | `/api/templates/:id` | Vorlage ändern oder löschen |
| POST | `/api/templates/:id/apply` | Buchung aus der Vorlage mit Datum heute anlegen, optional `{ amountCents }`; erhöht `useCount` |

## Belege

| Methode | Pfad | Zweck |
|---|---|---|
| POST | `/api/receipts` | Upload als multipart (`file`, optional `transactionId`) |
| GET | `/api/receipts/:id/url` | Signierte URL, 5 Minuten gültig |
| PATCH | `/api/receipts/:id` | `{ transactionId }` verknüpfen |
| DELETE | `/api/receipts/:id` | Datei und Datensatz löschen |

## Übersicht und Auswertung

`GET /api/dashboard?month=2026-10` liefert alles für die Übersicht:

```json
{
  "month": "2026-10", "today": "2026-10-12", "isCurrent": true, "daysInMonth": 31,
  "totals": { "incomeCents": 367000, "expenseCents": 176847, "budgetCents": 210000,
              "remainingCents": 33153, "utilizationPct": 84 },
  "deltas": { "incomePct": 0, "expensePct": -1.1, "balancePct": 1.0 },
  "sparklines": { "income": [325000, "…"], "expense": ["…"], "balance": ["…"] },
  "burn": {
    "cumulative": [108898, 113858, "…"],
    "planStartCents": 108898,
    "projectedEndCents": 223587, "projectedOverCents": 13587, "dailyPaceCents": 2460
  },
  "categories": [ { "id": "…", "name": "Freizeit", "color": "#C98500", "budgetCents": 20000,
                    "spentCents": 23150, "utilizationPct": 116, "status": "OVER", "sharePct": 13 } ],
  "recent": [ "…6 neueste Buchungen…" ],
  "goal": { "id": "…", "name": "Notgroschen", "currentCents": 314000, "targetCents": 500000,
            "targetDate": "2027-06-30", "projectedReachMonth": "2027-10", "lastTransferCents": 21868 },
  "alerts": [ "…offene Alerts…" ]
}
```

| Methode | Pfad | Zweck |
|---|---|---|
| GET | `/api/analytics/months?count=6` | Monatsreihe mit `hasData` je Monat; Durchschnitt, teuerster Monat und Summe der Überträge |
| GET | `/api/analytics/daily?month=` | Ausgaben pro Tag ohne Fixkosten (Kalender) |
| GET | `/api/analytics/weekdays?month=` | Durchschnitt je Wochentag ohne Fixkosten |
| GET | `/api/analytics/category-change?month=` | Veränderung je Kategorie gegenüber dem Vormonat (US-39) |

## Sparziele

| Methode | Pfad | Zweck |
|---|---|---|
| GET | `/api/goals` | Ziele mit Stand, Prozent, Prognose zum Zieldatum, erwartetem Erreichen und Status (`ON_TRACK`, `TIGHT`, `LATE`); dazu `totalCents` über alle aktiven Ziele |
| POST | `/api/goals` | `{ name, targetCents, targetDate, startCents? }`; Anteile werden neu verteilt, siehe Schritt 09 |
| PATCH | `/api/goals/:id` | Name, Ziel oder Datum ändern |
| DELETE | `/api/goals/:id` | Archivieren |
| PUT | `/api/goals/shares` | `{ shares: [{ goalId, sharePct }] }`; Summe muss 100 sein |
| GET | `/api/goals/transfers?months=6` | Überträge je abgeschlossenem Monat und Ziel; `reason` bei leeren Monaten: `OVER_BUDGET`, `NOTHING_LEFT`, `NO_BOOKINGS`, `NO_OPEN_GOAL` |

## Prognose, Empfehlungen, Warnungen, Export

| Methode | Pfad | Zweck |
|---|---|---|
| GET | `/api/forecast?months=12` | `months` (3, 6 oder 12) mit `expectedCents`, `lowCents`, `highCents`, `budgetCents`, `over`, `rolloverCents`; `summary`; `categories` mit Differenz zum Budget; `goals` mit Verlauf; `basedOnMonths`; `disclaimer` |
| GET | `/api/recommendations` | `items` je Kategorie mit Begründung, `balance` mit Verschiebungen und Netto-Wirkung, `reason` wenn die Historie nicht reicht |
| POST | `/api/recommendations/apply` | `{ items: [{ categoryId, amountCents }] }`, gilt ab dem nächsten Monat |
| POST | `/api/recommendations/dismiss` | `{ categoryId }`, 3 Monate lang nicht mehr vorschlagen; Antwort `{ categoryId, until }` |
| GET | `/api/alerts?open=true&cursor=&limit=` | Warnungen mit fertiger deutscher `message`, neueste zuerst; `open=true` nur offene |
| POST | `/api/alerts/:id/ack` | „Das war ich“ oder „Gesehen“; Antwort ist die Warnung |
| POST | `/api/export` | `{ format: "pdf" | "csv", include: { forecastMonths: 3 | 6 | 12 | null, budgets, transactions, goals } }`, Antwort ist die Datei; höchstens 10 pro Stunde und Nutzer |

## Jobs

| Methode | Pfad | Zweck |
|---|---|---|
| POST | `/api/cron/recurring` | Fällige wiederkehrende Buchungen erzeugen; Header `Authorization: Bearer $CRON_SECRET` |
| POST | `/api/cron/month-close` | Abgeschlossene Monate für alle Nutzer abschließen; idempotent |
| POST | `/api/cron/cleanup` | Dateien gelöschter Konten, altes Protokoll, abgelaufene Sessions und Links entfernen |
| GET | `/api/health` | Prüft Datenbank und Speicher |
