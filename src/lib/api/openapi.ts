/**
 * Builds the OpenAPI document from src/lib/api/operations.ts. Used by `pnpm openapi`, which
 * writes docs/openapi.yaml, and by the contract test, which checks that file is up to date.
 */
import { stringify } from "yaml";
import {
  createDocument,
  type ZodOpenApiOperationObject,
  type ZodOpenApiPathsObject,
  type ZodOpenApiResponseObject,
} from "zod-openapi";
import { errorBody } from "./common";
import { operations, type Operation } from "./operations";

const ERROR_DESCRIPTIONS: Record<number, string> = {
  400: "Ungültige Eingabe; `details` nennt die Felder",
  401: "Nicht angemeldet",
  403: "E-Mail-Adresse nicht bestätigt (`EMAIL_NOT_VERIFIED`) oder Anfrage von fremder Seite (`FORBIDDEN_ORIGIN`)",
  404: "Nicht gefunden, auch bei Daten anderer Nutzer",
  409: "Konflikt mit vorhandenen Daten",
  413: "Datei zu groß",
  429: "Zu viele Anfragen; der Header `Retry-After` nennt die Wartezeit in Sekunden",
  500: "Unerwarteter Fehler, ohne Einzelheiten",
  503: "Datenbank oder Speicher nicht erreichbar",
};

/** The error statuses an operation can answer: from its kind, its input and its own list. */
export function errorStatuses(operation: Operation): number[] {
  const statuses = new Set<number>([500, ...(operation.errors ?? [])]);
  if (operation.auth === "session") [401, 403].forEach((status) => statuses.add(status));
  if (operation.auth === "cron") statuses.add(401);
  if (operation.query || operation.body || operation.path.includes("{month}")) statuses.add(400);
  if (operation.path.includes("{id}")) statuses.add(404);
  return [...statuses].sort((a, b) => a - b);
}

function operationId({ method, path }: Operation): string {
  const words = path
    .replace(/^\/api\//, "")
    .split(/[/-]/)
    .map((part) => part.replace(/[{}]/g, ""))
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1));
  return method + words.join("");
}

function toOpenApi(operation: Operation): ZodOpenApiOperationObject {
  const responses: Record<string, ZodOpenApiResponseObject> = {};
  for (const [status, response] of Object.entries(operation.responses)) {
    responses[status] = {
      description: response.description,
      ...(response.schema
        ? { content: { "application/json": { schema: response.schema } } }
        : response.contentType
          ? {
              content: Object.fromEntries(
                response.contentType.map((type) => [
                  type,
                  { schema: { type: "string", format: "binary" } },
                ]),
              ),
            }
          : {}),
    };
  }
  for (const status of errorStatuses(operation)) {
    responses[String(status)] = {
      description: ERROR_DESCRIPTIONS[status]!,
      content: { "application/json": { schema: errorBody } },
    };
  }

  return {
    operationId: operationId(operation),
    tags: [operation.tag],
    summary: operation.summary,
    ...(operation.description ? { description: operation.description } : {}),
    security:
      operation.auth === "session"
        ? [{ session: [] }]
        : operation.auth === "cron"
          ? [{ cron: [] }]
          : [],
    ...(operation.path_params || operation.query
      ? {
          requestParams: {
            ...(operation.path_params ? { path: operation.path_params } : {}),
            ...(operation.query ? { query: operation.query } : {}),
          },
        }
      : {}),
    ...(operation.body
      ? {
          requestBody: {
            required: !operation.body.optional,
            content: {
              [operation.body.multipart ? "multipart/form-data" : "application/json"]: {
                schema: operation.body.schema,
              },
            },
          },
        }
      : {}),
    responses,
  };
}

export function createOpenApiDocument() {
  const paths: ZodOpenApiPathsObject = {};
  for (const operation of operations) {
    paths[operation.path] = { ...paths[operation.path], [operation.method]: toOpenApi(operation) };
  }
  return createDocument(
    {
      openapi: "3.1.0",
      info: {
        title: "Expenses Tracker API",
        version: "1.0.0",
        description: [
          "REST-API des Expenses Trackers. Erzeugt aus den Zod-Schemas in `src/lib/api/` mit `pnpm openapi`; nicht von Hand ändern.",
          "",
          "- Beträge sind ganze Cent, Monate `YYYY-MM`, Tage `YYYY-MM-DD`, beides in Europe/Berlin; Zeitpunkte in UTC.",
          "- Ändernde Anfragen brauchen den eigenen `Origin`.",
          "- Jede Antwort trägt den Header `x-request-id`; er steht auch im Log.",
          '- Fehler: `{ "error": { "code", "message", "details"? } }`, Meldungen auf Deutsch. Unbekannte Pfade unter `/api` antworten mit 404 in diesem Format.',
        ].join("\n"),
      },
      servers: [{ url: "http://localhost:3000", description: "Lokal" }],
      tags: [
        "Konto",
        "Kategorien und Budgets",
        "Buchungen",
        "Wiederkehrend und Vorlagen",
        "Belege",
        "Übersicht und Auswertung",
        "Sparziele",
        "Prognose und Empfehlungen",
        "Warnungen",
        "Export",
        "Betrieb",
      ].map((name) => ({ name })),
      components: {
        securitySchemes: {
          session: {
            type: "apiKey",
            in: "cookie",
            name: "better-auth.session_token",
            description: "Session-Cookie von Better Auth; über HTTPS mit dem Präfix `__Secure-`",
          },
          cron: {
            type: "http",
            scheme: "bearer",
            description: "`CRON_SECRET` aus der Umgebung",
          },
        },
      },
      paths,
    },
    { reused: "inline" },
  );
}

export function openApiYaml(): string {
  return stringify(createOpenApiDocument(), { lineWidth: 0 });
}
