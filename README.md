# Expenses Tracker

Web-App für Privatpersonen: Einnahmen und Ausgaben erfassen, Budgets je Kategorie, Sparziele, Prognose.
Die Unterlagen liegen in `.claude/docs/`.

## Voraussetzungen

- Node.js LTS
- pnpm (`npm install -g pnpm`)
- Docker Desktop

## Start

```
cp .env.example .env
docker compose up -d
pnpm install
pnpm dev
```

Danach antwortet http://localhost:3000/api/health mit `{ "ok": true }`.

## Lokale Dienste

| Dienst                                         | Adresse               | Zugang                      |
| ---------------------------------------------- | --------------------- | --------------------------- |
| Mailpit                                        | http://localhost:8025 | –                           |
| Dateispeicher-Konsole (Silo, MinIO-kompatibel) | http://localhost:9001 | `minioadmin` / `minioadmin` |

## Prüfen

```
pnpm test
pnpm lint
pnpm typecheck
```
