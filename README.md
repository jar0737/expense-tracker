# Expenses Tracker

Web-App für Privatpersonen: Einnahmen und Ausgaben erfassen, Budgets je Kategorie, Sparziele, Prognose.
Die Unterlagen liegen in `.claude/docs/`, die API ist in `.claude/docs/openapi.yaml` beschrieben.

## Voraussetzungen

- Node.js LTS
- pnpm (`npm install -g pnpm`)
- Docker Desktop

## Start

```
cp .env.example .env
docker compose up -d
pnpm install
pnpm db:migrate
pnpm db:seed
pnpm dev
```

Danach antwortet http://localhost:3000/api/health mit `{ "ok": true }`. Der Demo-Nutzer ist `demo@expenses.local` mit dem Passwort `Demo-Passwort-2026`.

## Lokale Dienste

| Dienst                                         | Adresse               | Zugang                      |
| ---------------------------------------------- | --------------------- | --------------------------- |
| Mailpit                                        | http://localhost:8025 | –                           |
| Dateispeicher-Konsole (Silo, MinIO-kompatibel) | http://localhost:9001 | `minioadmin` / `minioadmin` |

## Befehle

| Befehl                         | Zweck                                                                          |
| ------------------------------ | ------------------------------------------------------------------------------ |
| `pnpm dev`                     | Next.js lokal                                                                  |
| `pnpm test`                    | Vitest gegen die Test-Datenbank (`DATABASE_URL_TEST`)                          |
| `pnpm lint` / `pnpm typecheck` | ESLint und TypeScript                                                          |
| `pnpm bench`                   | Antwortzeiten aller Lese-Endpunkte und `EXPLAIN`, siehe `PERFORMANCE.md`       |
| `pnpm openapi`                 | `.claude/docs/openapi.yaml` aus den Zod-Schemas in `src/lib/api/` neu erzeugen |
| `pnpm db:migrate`              | Migration anlegen und anwenden (`prisma migrate dev`)                          |
| `pnpm db:seed`                 | Demo-Nutzer mit den Daten aus dem Mockup neu anlegen                           |
| `pnpm db:reset`                | Datenbank neu aufsetzen und Seed einspielen                                    |

Ändert sich ein Schema in `src/lib/api/`, muss `pnpm openapi` laufen; sonst schlägt der Vertragstest fehl.

## Betrieb

### Bauen und starten

```
pnpm install --frozen-lockfile
pnpm exec prisma migrate deploy
pnpm build
pnpm start            # Port über PORT, Standard 3000
```

Gebraucht werden PostgreSQL, ein S3-kompatibler Speicher mit einem privaten Bucket und ein SMTP-Zugang.

### Docker-Image

```
docker build -t expenses-tracker .
docker run --rm --env-file prod.env expenses-tracker node_modules/.bin/prisma migrate deploy   # vor jedem Update
docker run -d --name expenses --env-file prod.env -p 127.0.0.1:3000:3000 expenses-tracker
```

- `prod.env` enthält die Variablen aus der Tabelle unten und liegt nur auf dem Server, nie im Repository.
- Das Image läuft als Nutzer `node` und meldet seinen Zustand über `/api/health` (Docker `HEALTHCHECK`).
- Beim Bauen lädt `pnpm build` die Schrift Satoshi von Fontshare; der Build braucht dafür Internet.
- Der Port bleibt an `127.0.0.1` gebunden; nach außen spricht nur der Proxy (siehe unten).

### Anbieter in der EU

Ein Beispiel, das ohne Datenübermittlung in Drittländer auskommt:

| Teil                           | Beispiel                                                                                 | Hinweis                           |
| ------------------------------ | ---------------------------------------------------------------------------------------- | --------------------------------- |
| Server für Container und Proxy | eine VM bei Hetzner (Deutschland) oder Scaleway (Frankreich)                             | 2 vCPU, 4 GB RAM genügen          |
| PostgreSQL                     | verwaltete Datenbank in derselben Region, oder ein Postgres-Container mit eigenem Volume | Version 18; Backups siehe unten   |
| S3 für Belege                  | Hetzner Object Storage, Scaleway Object Storage oder IONOS S3                            | privater Bucket, Versionierung an |
| SMTP                           | Mailanbieter mit Sitz in der EU                                                          | nur Bestätigungs- und Reset-Mails |

Mit jedem Anbieter einen Vertrag zur Auftragsverarbeitung (Art. 28 DSGVO) schließen.

### Umgebungsvariablen

Alle werden beim Start geprüft (`src/lib/env.ts`). Fehlt eine Pflicht-Variable, bricht die App mit Exit-Code 1 ab und nennt sie, ohne Werte auszugeben. Vorlage: `.env.example`.

| Variable                         | Pflicht | Bedeutung                                                                                                            |
| -------------------------------- | ------- | -------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                   | ja      | PostgreSQL                                                                                                           |
| `DATABASE_URL_TEST`              | nein    | Nur für `pnpm test`                                                                                                  |
| `BETTER_AUTH_SECRET`             | ja      | Mindestens 32 Zeichen, etwa `openssl rand -base64 32`. Signiert Sessions und Links und pseudonymisiert das Protokoll |
| `BETTER_AUTH_URL`                | ja      | Öffentliche Adresse der App, etwa `https://budget.example.de`. Ändernde Anfragen müssen von diesem Origin kommen     |
| `SMTP_HOST`, `SMTP_PORT`         | ja      | Mailserver für Bestätigungs- und Reset-Mails                                                                         |
| `SMTP_USER`, `SMTP_PASS`         | nein    | Zugang zum Mailserver                                                                                                |
| `MAIL_FROM`                      | ja      | Absender, etwa `"Expenses Tracker <noreply@example.de>"`                                                             |
| `S3_ENDPOINT`, `S3_REGION`       | ja      | S3-kompatibler Speicher für Belege                                                                                   |
| `S3_BUCKET`                      | ja      | Bucket für Belege; nicht öffentlich, Zugriff nur über signierte Links                                                |
| `S3_ACCESS_KEY`, `S3_SECRET_KEY` | ja      | Zugang zum Bucket                                                                                                    |
| `CRON_SECRET`                    | ja      | Mindestens 16 Zeichen; Bearer-Token der Cron-Endpunkte                                                               |
| `APP_TIMEZONE`                   | ja      | Muss `Europe/Berlin` sein                                                                                            |
| `LOG_LEVEL`                      | nein    | `fatal`, `error`, `warn`, `info` (Standard), `debug`, `trace` oder `silent`                                          |

### Proxy

Vor der App steht genau ein Reverse-Proxy mit HTTPS (etwa nginx oder Caddy):

- Er hängt die Adresse des Clients an `X-Forwarded-For` an. Die Rate Limits je Adresse zählen die letzte Adresse dieses Headers; frühere Einträge kann ein Client selbst setzen.
- Er reicht `Host` und `Origin` unverändert durch.
- Er lässt Anfragen bis 11 MB durch (Belege bis 10 MB), bei nginx `client_max_body_size 11m;`.
- Eine eingehende `X-Request-Id` (8 bis 64 Zeichen aus `A-Z a-z 0-9 _ -`) übernimmt die App in ihr Log.

### Cron

Drei Aufgaben, täglich in Europe/Berlin. Beim Laden der Übersicht holt die App fällige Buchungen und Abschlüsse für den angemeldeten Nutzer zusätzlich nach; die Jobs sorgen dafür, dass das für alle Nutzer geschieht.

```
CRON_TZ=Europe/Berlin
0  3 * * *  curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" https://budget.example.de/api/cron/recurring
15 3 * * *  curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" https://budget.example.de/api/cron/month-close
30 3 * * *  curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" https://budget.example.de/api/cron/cleanup
```

- `recurring`: legt fällige wiederkehrende Buchungen an.
- `month-close`: schließt vergangene Monate ab und verteilt den Übertrag auf die Sparziele. Fällige wiederkehrende Buchungen legt er vorher selbst an, denn ein Monat wird erst mit allen seinen Buchungen abgeschlossen.
- `cleanup`: löscht offene Dateien gelöschter Konten, Protokolleinträge älter als 90 Tage, abgelaufene Sessions und Links.

Alle drei lassen sich gefahrlos wiederholen.

### Logs

Die App schreibt JSON-Zeilen auf stdout, eine je API-Anfrage mit Methode, Pfad ohne Query, Status, Dauer und `requestId`. Dieselbe ID steht im Antwort-Header `x-request-id`. Beträge, Beschreibungen, Notizen, E-Mail-Adressen, Passwörter und Tokens werden geschwärzt; Fehler erscheinen nur mit Name, Code und Stack, nie mit ihrer Meldung.

### Backup

Datenbank und Bucket gehören zusammen: Belege liegen im Bucket, ihre Zuordnung in der Datenbank.

- **Datenbank:** täglich `pg_dump --format=custom "$DATABASE_URL" > expenses-$(date +%F).dump`, mehrere Generationen aufheben, verschlüsselt außerhalb des Servers. Zurückspielen mit `pg_restore --clean --if-exists -d "$DATABASE_URL" expenses-JJJJ-MM-TT.dump`, danach `pnpm exec prisma migrate deploy`.
- **Belege:** Versionierung im Bucket einschalten oder den Bucket regelmäßig spiegeln (etwa `mc mirror` oder `rclone sync`).
- **`BETTER_AUTH_SECRET`** sicher aufbewahren. Ohne ihn sind alle Sessions ungültig, und die Einträge im Protokoll lassen sich keinem Nutzer mehr zuordnen.
- Dumps enthalten Finanzdaten: nie ins Repository (`*.dump` steht in `.gitignore`) und nicht unverschlüsselt weitergeben.
- Gelöschte Konten bleiben in älteren Backups erhalten, bis diese ablaufen, und kommen mit einem Restore zurück. Die Aufbewahrungsdauer der Backups gehört deshalb in die Datenschutzerklärung.

### Datenschutz

- Die App speichert Finanzdaten, Belege (Fotos, auch mit Ortsdaten bei HEIC) und Notizen. Datenbank, Bucket und Backups liegen deshalb verschlüsselt und nur in der EU.
- Logs enthalten keine Beträge, Beschreibungen, Adressen oder Passwörter (siehe „Logs“). Logs des Proxys enthalten IP-Adressen: kurz aufbewahren, etwa 7 Tage.
- Mails gehen nur zur Bestätigung des Kontos und zum Zurücksetzen des Passworts.
- Nutzer exportieren ihre Daten selbst (Konto › „Meine Daten exportieren“) und löschen ihr Konto selbst; `cleanup` entfernt danach die Belege im Bucket.
- Vor dem Start fehlen noch Datenschutzerklärung und Nutzungsbedingungen (siehe `.claude/docs/PROGRESS.md`). Sie nennen Anbieter, Zwecke, Speicherdauer der Backups und Logs.
