# Abnahme Backend (Schritt 14)

Stand 27.11.2026. Jede User Story aus SPEC 2 mit Endpunkt und den Tests, die sie abdecken. Angaben als `Datei` › „Testname“. Ein Haken heißt: der Backend-Teil ist gebaut und durch die genannten Tests gesichert. Was erst das Frontend zeigt, steht unter „Offen“.

Für alle Endpunkte zusätzlich:

- **Vertrag:** `tests/app/api/contract.test.ts` › „%s (%s) answers as documented“ ruft jede der 55 Operationen auf und prüft Antwort und Status gegen `openapi.yaml`.
- **Mandantentrennung:** `tests/app/api/tenant-isolation.test.ts` prüft jede Route mit fremden IDs (404) und dass Nutzer A unverändert bleibt.
- **Fehler:** `tests/app/api/errors.test.ts` prüft für jede Route mit Session das Standardformat bei 500, ohne Stacktrace.

Befehle: `pnpm test` (1277 Tests), `pnpm lint`, `pnpm typecheck`, `pnpm bench`.

## User Stories

### US-01 Registrieren und anmelden

- [x] Endpunkte: `POST /api/auth/sign-up/email`, `GET /api/auth/verify-email`, `POST /api/auth/sign-in/email`, `GET /api/me`
- `tests/app/api/auth/route.test.ts` › „runs from registration via mail link and login to /api/me“
- `tests/app/api/auth/route.test.ts` › „creates settings and the starter categories“
- `tests/app/api/auth/route.test.ts` › „sets a protected cookie that lasts 30 days“
- `tests/app/api/auth/route.test.ts` › „answers 429 after 5 wrong passwords, in German“

### US-02 Konto bearbeiten, Notizen ablegen

- [x] Endpunkte: `PATCH /api/me`, `POST /api/auth/change-email`, `POST /api/auth/change-password`
- `tests/app/api/account.test.ts` › „saves names and notes, and clears them again“
- `tests/app/api/account.test.ts` › „changes only after the new address was confirmed“
- `tests/app/api/account.test.ts` › „ends all other sessions, even if the client does not ask for it“

### US-03 Zwischen Übersichten navigieren

- [x] Backend: jede Ansicht hat einen eigenen Endpunkt mit Monatsauswahl, etwa `GET /api/dashboard?month=`, `GET /api/budgets/{month}`, `GET /api/analytics/*`
- `tests/app/api/dashboard-and-analytics.test.ts` › „%s shows user A their own data“
- `tests/app/api/dashboard-and-analytics.test.ts` › „uses the current month when none is given“
- Offen: Navigation selbst (Schritte 15 bis 20)

### US-04 Übersicht: Ausgaben, Budget, verbleibend, Auslastung, Buchungen je Kategorie

- [x] Endpunkt: `GET /api/dashboard`
- `tests/server/services/dashboard.test.ts` › „has the totals from the mockup“
- `tests/server/services/dashboard.test.ts` › „has the burn chart and projection from the mockup“
- `tests/server/services/dashboard.test.ts` › „has categories, the 6 newest bookings and the main goal“
- `tests/server/services/dashboard.test.ts` › „works for a new user without any data“

### US-05 Ausgaben und Einnahmen erfassen

- [x] Endpunkte: `POST /api/transactions`, `POST /api/transactions/bulk`, `PATCH` und `DELETE /api/transactions/{id}`
- `tests/app/api/transactions.test.ts` › „creates, changes and deletes a booking“
- `tests/server/services/transactions.test.ts` › „returns the booking, its budget impact and empty alerts“
- `tests/server/services/transactions.test.ts` › „creates a rule and links the first booking when recurring is set“
- `tests/app/api/transactions.test.ts` › „saves nothing and names index and field for each bad entry“
- `tests/app/api/transactions.test.ts` › „answers 400 with the German message for the wrong kind“

### US-06 Monatliches Budget anpassen

- [x] Endpunkte: `PUT /api/budgets/{month}`, `GET /api/budgets/{month}`, `PATCH /api/me/settings` (Gesamtziel, Warnschwelle)
- `tests/server/services/budgets.test.ts` › „does not change October when a new budget starts in November“
- `tests/server/services/budgets.test.ts` › „shows Freizeit over budget and Abos & Verträge as warning in October“
- `tests/server/services/budgets.test.ts` › „switches Abos & Verträge to OK at a threshold of 90“
- `tests/app/api/categories-and-budgets.test.ts` › „sets budgets and answers 409 for a past month“

### US-07 Nach Monaten filtern

- [x] Endpunkte: `GET /api/transactions?month=`, `GET /api/transactions/summary?month=`, `GET /api/dashboard?month=`
- `tests/server/services/transactions.test.ts` › „lists the 22 October bookings and the summary adds up“
- `tests/server/services/dashboard.test.ts` › „treats a past month as complete“

### US-08 Suchen nach Datum, Beschreibung, Kategorie und mehr

- [x] Endpunkt: `GET /api/transactions?q=&categoryId=&type=&recurring=`
- `tests/server/services/transactions.test.ts` › „finds a booking by %j“ (Beschreibung, Betrag „64,30“, Datum „12.10.2026“)
- `tests/server/services/transactions.test.ts` › „finds by category name“
- `tests/server/services/transactions.test.ts` › „filters by type, category and recurring“
- `tests/server/services/transactions.test.ts` › „sorts newest first and pages through without duplicates or gaps“

### US-22 Abmelden, Passwort per Mail zurücksetzen

- [x] Endpunkte: `POST /api/auth/sign-out`, `POST /api/auth/request-password-reset`, `POST /api/auth/reset-password`
- `tests/app/api/auth/route.test.ts` › „ends with sign-out, after which /api/me answers 401“
- `tests/app/api/auth/route.test.ts` › „changes the password by mail, voids the old one and ends other sessions“
- `tests/app/api/auth/route.test.ts` › „answers the same for known and unknown addresses and only mails known ones“

### US-23 Konto mit allen Daten löschen

- [x] Endpunkte: `DELETE /api/me`, `POST /api/me/export` (Datenexport vorher)
- `tests/app/api/account.test.ts` › „removes every trace of the demo user and keeps others“
- `tests/app/api/account.test.ts` › „deletes the account even if the storage fails, and cleans up later“
- `tests/app/api/account.test.ts` › „cannot be used to guess the password“
- `tests/app/api/account.test.ts` › „contains everything of the demo user and no secrets“

### US-24 Kategorien bearbeiten und löschen, betroffene Buchungen neu zuordnen

- [x] Endpunkte: `POST /api/categories`, `PATCH` und `DELETE /api/categories/{id}?moveTo=`
- `tests/server/services/categories.test.ts` › „moves bookings, rules and templates to the target and keeps all sums“
- `tests/server/services/categories.test.ts` › „answers 409 with the counts when it is in use and no target is given“
- `tests/server/services/categories.test.ts` › „renames, recolors and sorts“
- `tests/app/api/categories-and-budgets.test.ts` › „gives the counts on DELETE without moveTo, and moves with moveTo“

### US-25 Erklärungen zu Begriffen

- [x] Backend: Einstellung `showHelp` über `PATCH /api/me/settings`, zurück in `GET /api/me`
- `tests/app/api/account.test.ts` › „saves %j and returns it from /api/me“
- Offen: Glossar und Erklärungen in der Oberfläche (Schritt 20)

### US-26 Vorlagen

- [x] Endpunkte: `GET`, `POST /api/templates`, `PATCH`, `DELETE /api/templates/{id}`, `POST /api/templates/{id}/apply`
- `tests/app/api/recurring-and-templates.test.ts` › „creates, changes and deletes a template“
- `tests/app/api/recurring-and-templates.test.ts` › „apply books with today's date and raises useCount“
- `tests/app/api/recurring-and-templates.test.ts` › „lists by use, most used first“

### US-27 Mehrere Sparziele mit Verteilung des Restbetrags

- [x] Endpunkte: `GET`, `POST /api/goals`, `PATCH`, `DELETE /api/goals/{id}`, `PUT /api/goals/shares`, `GET /api/goals/transfers`, Cron `POST /api/cron/month-close`
- `tests/server/jobs/month-close.test.ts` › „stores the sums and splits the rollover 70/30“
- `tests/server/jobs/month-close.test.ts` › „transfers nothing when the budget was exceeded“
- `tests/server/jobs/month-close.test.ts` › „gives nothing to a reached goal and everything to the rest“
- `tests/server/jobs/month-close.test.ts` › „closes once when two runs race“
- `tests/app/api/goals.test.ts` › „rejects a sum other than 100, a missing, a double and a negative share“
- `tests/app/api/goals.test.ts` › „lists every closed month with its reason“

### US-28 Helles oder dunkles Design

- [x] Backend: Einstellung `theme` (`DARK`, `LIGHT`, `SYSTEM`) über `PATCH /api/me/settings`
- `tests/app/api/account.test.ts` › „saves %j and returns it from /api/me“
- Offen: helles Design in der Oberfläche (Schritt 20)

### US-39 Veränderung der Ausgaben je Kategorie

- [x] Endpunkt: `GET /api/analytics/category-change?month=`
- `tests/server/services/dashboard.test.ts` › „changes Freizeit by +18 % and Sonstiges by -35 % in September“
- `tests/server/services/dashboard.test.ts` › „shows a category as new when the month before had nothing“

## Qualitätsanforderungen

### QA-01 App-Start unter 2 Sekunden

- [x] Backend: jeder Lese-Endpunkt mit p95 unter 200 ms, im Prozess und über HTTP gegen den Produktions-Build; jede Abfrage kann einen Index nutzen. Gemessen mit `pnpm bench`, Ergebnisse in `PERFORMANCE.md`
- `tests/server/domain/recurrence.test.ts` › „does not walk through all past dates of an old rule“
- Offen: Ladezeit der Seiten (LCP) mit Lighthouse, sobald es das Frontend gibt

### QA-03 Konto wird per Bestätigungsmail aktiviert

- [x] Endpunkte: `POST /api/auth/sign-up/email`, `GET /api/auth/verify-email`
- `tests/app/api/auth/route.test.ts` › „refuses the login before the e-mail is confirmed“
- `tests/app/api/auth/route.test.ts` › „answers 403 EMAIL_NOT_VERIFIED when the address is no longer confirmed“

## Weitere Ziele aus der Doku

### Belege (Schritt 07)

- [x] Endpunkte: `POST /api/receipts`, `PATCH`, `DELETE /api/receipts/{id}`, `GET /api/receipts/{id}/url`
- `tests/app/api/receipts.test.ts` › „stores a JPG that can be fetched through the signed URL as an image“
- `tests/app/api/receipts.test.ts` › „removes EXIF and GPS from %s“
- `tests/app/api/receipts.test.ts` › „takes the type from the content, not from the file name“
- `tests/app/api/receipts.test.ts` › „answers 413 in German above 10 MB“

### Export mit Prognose (Schritt 12)

- [x] Endpunkt: `POST /api/export`
- `tests/server/services/export.test.ts` › „has the last 12 closed months, and says where data is missing“
- `tests/server/services/export.test.ts` › „has budgets, forecast and goals with German values“
- `tests/server/services/export.test.ts` › „writes a description that looks like a formula as text“
- `tests/app/api/export.test.ts` › „stops after 10 exports per hour, for this user only“
- Offen: CSV einmal von Hand in Excel öffnen (siehe `PROGRESS.md`)

### Prognose und Budget-Empfehlungen (Schritt 10)

- [x] Endpunkte: `GET /api/forecast`, `GET /api/recommendations`, `POST /api/recommendations/apply`, `POST /api/recommendations/dismiss`
- `tests/server/services/forecast.test.ts` › „has a range of at least 5 % in every month“
- `tests/server/services/forecast.test.ts` › „recommends raising Freizeit and lowering Sonstiges, balanced with 40 €“
- `tests/server/services/forecast.test.ts` › „leaves a dismissed category out for three months“
- `tests/server/services/forecast.test.ts` › „applies from next month on and leaves the running month alone“
- Offen zur Bestätigung: Notgroschen ohne Erreichen in 12 Monaten statt „Oktober 2027“ (siehe `PROGRESS.md`)

### Warnung bei auffälligem Kaufverhalten (Schritt 11)

- [x] Endpunkte: `GET /api/alerts`, `POST /api/alerts/{id}/ack`, Einstellungen über `PATCH /api/me/settings`
- `tests/server/services/alerts.test.ts` › „finds exactly the alerts of the mockup when October is replayed“
- `tests/server/services/alerts.test.ts` › „warns when the budget is exceeded“
- `tests/server/services/alerts.test.ts` › „stays quiet when it is switched off“
- `tests/server/services/alerts.test.ts` › „keeps users apart“
- Offen zur Bestätigung: drei Abweichungen vom Wortlaut von SPEC 3.7 (siehe `PROGRESS.md`)

### Ausdrücklich nicht dabei

Bankanbindung, mehrere Währungen, Steuerfunktionen, Depot und Benachrichtigungs-Mails. Es gibt keine Endpunkte dafür; Mails gehen nur zur Kontobestätigung und zum Passwort-Reset; `tests/server/services/alerts.test.ts` › „finds exactly the alerts of the mockup when October is replayed“ prüft, dass Warnungen keine Mail auslösen.

## Härtung (Schritt 14)

- [x] Sicherheits-Header, CSP mit Nonce: `tests/proxy.test.ts` › „allows only own sources, and nobody may frame the app“
- [x] CSRF: `tests/server/auth/origin.test.ts`
- [x] Rate Limits: `tests/app/api/rate-limits.test.ts` › „limits an address over all users and actions“
- [x] Mandantentrennung über alle Routen: `tests/app/api/tenant-isolation.test.ts` › „has a case for every route and method under src/app/api“
- [x] Logs ohne Betrag und Beschreibung: `tests/server/log.test.ts` › „logs a booking without amount, description or note“
- [x] Fehler 500 ohne Stacktrace: `tests/app/api/errors.test.ts` › „%s answers a failing session lookup with the standard 500“
- [x] OpenAPI aktuell: `tests/app/api/contract.test.ts` › „keeps docs/openapi.yaml up to date (run pnpm openapi)“
- [x] `pnpm audit` ohne hohe oder kritische Funde

## Frontend (Schritt 21)

Stand 18.12.2026. Jede User Story mit der Seite, auf der sie zu sehen ist, und den End-to-End-Tests (`pnpm e2e`, Seed-Daten, feste Zeit 12.10.2026). Die Tests laufen in Chromium, Firefox, WebKit, Pixel 7 und iPhone 15; Ausnahmen stehen in `DECISIONS.md` (18.12.2026). Angaben als `Datei` › „Testname“.

| Story | Seite | E2E-Test |
|---|---|---|
| [x] US-01 Registrieren und anmelden | `/`, `/registrieren`, `/anmelden` | `auth.spec.ts` › „register, confirm by mail and sign in“, „signs in with the keyboard alone“; `landing.spec.ts` › „the address from the start page arrives in the registration“ |
| [x] US-02 Konto bearbeiten, Notizen | `/konto` | `stories.spec.ts` › „US-02: notes on the account are saved and come back after a reload“ |
| [x] US-03 Zwischen Übersichten navigieren | Navigation, Tab-Leiste | `stories.spec.ts` › „US-03: the navigation reaches every page and marks the current one“ |
| [x] US-04 Übersicht | `/uebersicht` | `overview.spec.ts` › „shows the figures of the mockup for October“, „shows the compact view on the phone“ |
| [x] US-05 Ausgaben und Einnahmen erfassen | `/erfassen`, `/buchungen` | `transactions.spec.ts` › „enters an expense; the list and the overview show it“, „saves four rows at once, and nothing when one is wrong“, „edits a booking and undoes a deletion“ |
| [x] US-06 Budget anpassen | `/budgets` | `budgets.spec.ts` › „a budget changes in its row with Enter, and Esc cancels“, „a warning threshold of 90 % puts Abos & Verträge back within budget“ |
| [x] US-07 Nach Monaten filtern | `/uebersicht`, `/buchungen` | `overview.spec.ts` › „switches to the month before and back“ |
| [x] US-08 Suchen | `/buchungen` | `transactions.spec.ts` › „searches for rewe and filters on Freizeit through the URL“ |
| [x] US-22 Abmelden, Passwort per Mail zurücksetzen | `/konto`, `/passwort-vergessen`, `/passwort-zuruecksetzen` | `stories.spec.ts` › „US-22: sign out, reset the password by mail and sign in with the new one“ |
| [x] US-23 Konto löschen | `/konto` | `account.spec.ts` › „deleting the account signs out and the login no longer works“ |
| [x] US-24 Kategorien bearbeiten und löschen | `/budgets` | `budgets.spec.ts` › „deleting Gesundheit moves its bookings to Sonstiges and keeps the sums“, „creates a category with a colour chosen by keyboard“ |
| [x] US-25 Erklärungen zu Begriffen | Übersicht, Budgets, Auswertung, Konto | `account.spec.ts` › „explanations open by keyboard, close with Esc and disappear when turned off“ |
| [x] US-26 Vorlagen | `/erfassen` | `transactions.spec.ts` › „saves the input as a template and applies it“ |
| [x] US-27 Sparziele mit Verteilung | `/sparziele` | `goals.spec.ts` › „saves a 60/40 split and shows it for 312,40 €“, „creates, edits and archives a goal; three goals need shares that add up to 100“ |
| [x] US-28 Helles oder dunkles Design | `/konto` | `account.spec.ts` › „the light theme applies at once and is rendered by the server after a reload“; `contrast.spec.ts` |
| [x] US-39 Veränderung je Kategorie | `/auswertung` | `analysis.spec.ts` › „every chart of the analysis opens as a table“ |
| [x] Belege | `/erfassen` | `transactions.spec.ts` › „links a receipt from the phone with the booking“, „rejects a file that is not a receipt“ |
| [x] Export | Übersicht, Buchungen, Prognose | `analysis.spec.ts` › „exports a CSV from the bookings that Excel reads“, „exports a PDF from the forecast“ |
| [x] Prognose und Empfehlungen | `/prognose`, `/budgets` | `analysis.spec.ts` › „the forecast switches its horizon and always shows the disclaimer“; `budgets.spec.ts` › „taking a recommendation changes the budgets from next month on“ |
| [x] Warnungen | `/uebersicht` (auch auf dem Handy) | `stories.spec.ts` › „warnings of the month show on the overview and lead to their page“ |
| [x] Startseite | `/` | `landing.spec.ts` (drei Tests) |

### Qualität

- [x] **Barrierefreiheit:** `acceptance.spec.ts` › „axe finds no serious problems on any page in the dark/light theme“ prüft WCAG 2.2 A/AA auf Startseite, Anmeldeseiten und allen acht App-Seiten, ohne Verstöße „serious“ oder „critical“. Dazu `contrast.spec.ts`.
- [x] **Tastatur:** `acceptance.spec.ts` › „enter a booking, change a budget and export with the keyboard alone“ (nur Tab, Pfeiltasten, Leertaste, Enter).
- [x] **QA-01:** LCP 0,6 bis 0,9 s auf `/`, `/erfassen` und `/uebersicht`, JavaScript der Startseite 178,8 kB gzip; Werte in `PERFORMANCE.md`.
- [x] **Bewegung:** `acceptance.spec.ts` › „the loading sequence of the overview ends within 1.6 seconds“ und „with reduced motion nothing on the overview moves“.
- [x] **Abgleich mit dem Mockup:** Screenshots bei 1440 und 390 px angesehen (Schritte 16 bis 20 je Seite, Startseite neben `landing-3d.html` am 18.12.); Abweichungen stehen in `DECISIONS.md`.
- [x] **Betrieb:** README › „Docker-Image“, „Anbieter in der EU“, „Cron“, „Backup“, „Datenschutz“; `Dockerfile`.

### Offen (nur der Inhaber kann das entscheiden)

- Datenschutzerklärung und Nutzungsbedingungen liefern; die Registrierung nennt sie ohne Link.
- CSV-Export einmal von Hand in Excel öffnen.
- Bestätigt am 18.12.2026: Warnungen auf der Handy-Übersicht, Startseiten-Formular nur mit E-Mail, Standbild der 3D-Szene.

