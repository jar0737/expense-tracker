/**
 * Every API operation with its requests and responses. src/lib/api/openapi.ts turns this into
 * docs/openapi.yaml; tests/app/api/contract.test.ts checks that every route has an entry here
 * and that the real answers match the response schemas.
 */
import { z } from "zod";
import { idSchema, monthSchema } from "@/lib/validation";
import {
  accountDeleteSchema,
  dataExport,
  profile,
  profileUpdateSchema,
  settingsUpdateSchema,
} from "./account";
import { alertList, alertListQuerySchema } from "./alerts";
import {
  categoryChange,
  dailyVariable,
  dashboard,
  dashboardQuerySchema,
  monthCountQuerySchema,
  monthSeries,
  weekdayAverages,
} from "./analytics";
import {
  budgetHistory,
  budgetHistoryQuerySchema,
  budgetMonth,
  budgetPutSchema,
  categoryCreateSchema,
  categoryDeleteQuerySchema,
  categoryList,
  categoryListQuerySchema,
  categoryUpdated,
  categoryUpdateSchema,
  categoryWithBudget,
} from "./categories";
import { alert } from "./common";
import { exportSchema } from "./export";
import {
  forecast,
  forecastQuerySchema,
  recommendationApplySchema,
  recommendationDismissed,
  recommendationDismissSchema,
  recommendations,
} from "./forecast";
import {
  goal,
  goalCreateSchema,
  goalList,
  goalSharesSchema,
  goalTransfers,
  goalUpdateSchema,
  monthsQuerySchema,
} from "./goals";
import { cleanupRun, health, monthCloseRun, recurringRun } from "./jobs";
import { receipt, receiptLinkSchema, receiptUploadForm, receiptUrl } from "./receipts";
import {
  recurringCreateSchema,
  recurringList,
  recurringRule,
  recurringUpdateSchema,
  template,
  templateApplySchema,
  templateCreateSchema,
  templateList,
  templateUpdateSchema,
} from "./recurring";
import {
  monthQuerySchema,
  transactionBulkCreated,
  transactionBulkSchema,
  transactionDeleted,
  transactionInputSchema,
  transactionList,
  transactionListQuerySchema,
  transactionSummary,
  transactionUpdated,
  transactionUpdateSchema,
  transactionWritten,
} from "./transactions";

export type Method = "get" | "post" | "put" | "patch" | "delete";

export interface ApiResponse {
  description: string;
  /** JSON body; without it the answer is empty or a file (see contentType). */
  schema?: z.ZodType;
  /** For files: the media types the answer can have. */
  contentType?: string[];
}

export interface Operation {
  method: Method;
  /** OpenAPI style, for example "/api/transactions/{id}". */
  path: string;
  tag: string;
  summary: string;
  description?: string;
  /** session: signed in with a confirmed address; cron: bearer token; none: public. */
  auth: "session" | "cron" | "none";
  path_params?: z.ZodObject;
  query?: z.ZodObject;
  body?: { schema: z.ZodType; multipart?: boolean; optional?: boolean };
  responses: Record<number, ApiResponse>;
  /** Error statuses beyond the ones every operation of its kind can answer. */
  errors?: number[];
}

const idParam = z.object({ id: idSchema.meta({ description: "ID des Objekts" }) });
const monthParam = z.object({ month: monthSchema.meta({ description: "Monat als YYYY-MM" }) });

const ok = (description: string, schema?: z.ZodType): Record<number, ApiResponse> => ({
  200: { description, schema },
});
const created = (description: string, schema: z.ZodType): Record<number, ApiResponse> => ({
  201: { description, schema },
});
const noContent = (description: string): Record<number, ApiResponse> => ({
  204: { description },
});

export const operations: Operation[] = [
  // --- Konto -------------------------------------------------------------------------------------
  {
    method: "get",
    path: "/api/auth/{path}",
    tag: "Konto",
    summary: "Better Auth (lesend)",
    description:
      "Endpunkte von Better Auth, etwa `get-session` und `verify-email?token=…` (Link aus der Bestätigungsmail). Fehler kommen im API-Fehlerformat mit deutschen Meldungen.",
    auth: "none",
    path_params: z.object({
      path: z.string().meta({ description: "Pfad unter /api/auth, etwa get-session" }),
    }),
    responses: ok("Antwort von Better Auth"),
  },
  {
    method: "post",
    path: "/api/auth/{path}",
    tag: "Konto",
    summary: "Better Auth (ändernd)",
    description: [
      "Endpunkte von Better Auth, unter anderem:",
      "- `sign-up/email` `{ name, email, password }`: Registrieren, schickt die Bestätigungsmail",
      "- `sign-in/email` `{ email, password }`: Anmelden, setzt das Session-Cookie",
      "- `sign-out`: Abmelden",
      "- `request-password-reset` `{ email, redirectTo }` und `reset-password` `{ token, newPassword }`",
      "- `change-password` `{ currentPassword, newPassword }`: beendet alle anderen Sessions",
      "- `change-email` `{ newEmail }`: Bestätigung an die neue Adresse",
      "",
      "Passwörter: mindestens 12 Zeichen, Groß- und Kleinbuchstaben und eine Zahl. Anmelden, Registrieren, Reset und Änderungen: 5 Versuche je IP-Adresse und E-Mail in 15 Minuten (beim Anmelden und beim Passwortändern zählen nur Fehlversuche), 50 je IP-Adresse.",
    ].join("\n"),
    auth: "none",
    path_params: z.object({
      path: z.string().meta({ description: "Pfad unter /api/auth, etwa sign-in/email" }),
    }),
    responses: ok("Antwort von Better Auth"),
    errors: [400, 401, 403, 429],
  },
  {
    method: "get",
    path: "/api/me",
    tag: "Konto",
    summary: "Profil und Einstellungen",
    auth: "session",
    responses: ok("Profil und Einstellungen", profile),
  },
  {
    method: "patch",
    path: "/api/me",
    tag: "Konto",
    summary: "Profil ändern",
    auth: "session",
    body: { schema: profileUpdateSchema },
    responses: ok("Profil und Einstellungen", profile),
  },
  {
    method: "delete",
    path: "/api/me",
    tag: "Konto",
    summary: "Konto löschen",
    description:
      "Löscht das Konto mit allen Daten und Belegen endgültig. 5 Versuche in 15 Minuten.",
    auth: "session",
    body: { schema: accountDeleteSchema },
    responses: noContent("Gelöscht; das Session-Cookie wird entfernt"),
    errors: [429],
  },
  {
    method: "patch",
    path: "/api/me/settings",
    tag: "Konto",
    summary: "Einstellungen ändern",
    auth: "session",
    body: { schema: settingsUpdateSchema },
    responses: ok("Profil und Einstellungen", profile),
  },
  {
    method: "post",
    path: "/api/me/export",
    tag: "Konto",
    summary: "Datenexport (DSGVO)",
    description: "Alle gespeicherten Daten als JSON-Datei. Höchstens 5 pro Stunde.",
    auth: "session",
    responses: ok("Datei `meine-daten-YYYY-MM-DD.json`", dataExport),
    errors: [429],
  },

  // --- Kategorien und Budgets ----------------------------------------------------------------------
  {
    method: "get",
    path: "/api/categories",
    tag: "Kategorien und Budgets",
    summary: "Kategorien mit dem aktuellen Budget",
    description: "Ohne archivierte Kategorien.",
    auth: "session",
    query: categoryListQuerySchema,
    responses: ok("Kategorien", categoryList),
  },
  {
    method: "post",
    path: "/api/categories",
    tag: "Kategorien und Budgets",
    summary: "Kategorie anlegen",
    auth: "session",
    body: { schema: categoryCreateSchema },
    responses: created("Neue Kategorie", categoryWithBudget),
    errors: [409],
  },
  {
    method: "patch",
    path: "/api/categories/{id}",
    tag: "Kategorien und Budgets",
    summary: "Kategorie ändern",
    auth: "session",
    path_params: idParam,
    body: { schema: categoryUpdateSchema },
    responses: ok("Geänderte Kategorie", categoryUpdated),
    errors: [409],
  },
  {
    method: "delete",
    path: "/api/categories/{id}",
    tag: "Kategorien und Budgets",
    summary: "Kategorie löschen",
    description:
      "Mit Buchungen, Regeln oder Vorlagen ist `moveTo` Pflicht, sonst 409 `CATEGORY_IN_USE` mit `details.transactionCount`, `ruleCount` und `templateCount`.",
    auth: "session",
    path_params: idParam,
    query: categoryDeleteQuerySchema,
    responses: noContent("Gelöscht"),
    errors: [409],
  },
  {
    method: "get",
    path: "/api/budgets/{month}",
    tag: "Kategorien und Budgets",
    summary: "Budgets eines Monats",
    description: "Budget, Ausgaben, Auslastung und Status je Kategorie.",
    auth: "session",
    path_params: monthParam,
    responses: ok("Budgets des Monats", budgetMonth),
  },
  {
    method: "put",
    path: "/api/budgets/{month}",
    tag: "Kategorien und Budgets",
    summary: "Budgets setzen",
    description: "Gilt ab diesem Monat, bis ein späterer Monat etwas anderes setzt.",
    auth: "session",
    path_params: monthParam,
    body: { schema: budgetPutSchema },
    responses: ok("Budgets des Monats", budgetMonth),
  },
  {
    method: "get",
    path: "/api/budgets/history",
    tag: "Kategorien und Budgets",
    summary: "Auslastung je Kategorie und Monat",
    description: "Die Monate vor dem laufenden.",
    auth: "session",
    query: budgetHistoryQuerySchema,
    responses: ok("Auslastung", budgetHistory),
  },

  // --- Buchungen -----------------------------------------------------------------------------------
  {
    method: "get",
    path: "/api/transactions",
    tag: "Buchungen",
    summary: "Buchungen suchen und filtern",
    description: "Neueste zuerst, seitenweise.",
    auth: "session",
    query: transactionListQuerySchema,
    responses: ok("Buchungen", transactionList),
  },
  {
    method: "post",
    path: "/api/transactions",
    tag: "Buchungen",
    summary: "Buchung anlegen",
    description: "Antwortet mit der Wirkung auf das Budget und den entstandenen Warnungen.",
    auth: "session",
    body: { schema: transactionInputSchema },
    responses: created("Angelegt", transactionWritten),
    errors: [404],
  },
  {
    method: "patch",
    path: "/api/transactions/{id}",
    tag: "Buchungen",
    summary: "Buchung ändern",
    auth: "session",
    path_params: idParam,
    body: { schema: transactionUpdateSchema },
    responses: ok("Geändert", transactionUpdated),
    errors: [409],
  },
  {
    method: "delete",
    path: "/api/transactions/{id}",
    tag: "Buchungen",
    summary: "Buchung löschen",
    auth: "session",
    path_params: idParam,
    responses: ok("Gelöscht", transactionDeleted),
  },
  {
    method: "post",
    path: "/api/transactions/bulk",
    tag: "Buchungen",
    summary: "Monatserfassung",
    description:
      "Bis zu 100 Buchungen, ganz oder gar nicht. Fehlerhafte Einträge stehen mit Index und Feld in `details.items`, auch eine fremde oder unbekannte Kategorie. Höchstens 30 pro Stunde.",
    auth: "session",
    body: { schema: transactionBulkSchema },
    responses: created("Angelegt", transactionBulkCreated),
    errors: [429],
  },
  {
    method: "get",
    path: "/api/transactions/summary",
    tag: "Buchungen",
    summary: "Kopfzahlen der Buchungsliste",
    auth: "session",
    query: monthQuerySchema,
    responses: ok("Summen des Monats", transactionSummary),
  },

  // --- Wiederkehrend und Vorlagen ---------------------------------------------------------------------
  {
    method: "get",
    path: "/api/recurring",
    tag: "Wiederkehrend und Vorlagen",
    summary: "Wiederkehrende Buchungen",
    auth: "session",
    responses: ok("Regeln", recurringList),
  },
  {
    method: "post",
    path: "/api/recurring",
    tag: "Wiederkehrend und Vorlagen",
    summary: "Wiederkehrende Buchung anlegen",
    auth: "session",
    body: { schema: recurringCreateSchema },
    responses: created("Neue Regel", recurringRule),
    errors: [404],
  },
  {
    method: "patch",
    path: "/api/recurring/{id}",
    tag: "Wiederkehrend und Vorlagen",
    summary: "Wiederkehrende Buchung ändern oder pausieren",
    auth: "session",
    path_params: idParam,
    body: { schema: recurringUpdateSchema },
    responses: ok("Geänderte Regel", recurringRule),
  },
  {
    method: "delete",
    path: "/api/recurring/{id}",
    tag: "Wiederkehrend und Vorlagen",
    summary: "Wiederkehrende Buchung löschen",
    description: "Bereits erzeugte Buchungen bleiben.",
    auth: "session",
    path_params: idParam,
    responses: noContent("Gelöscht"),
  },
  {
    method: "get",
    path: "/api/templates",
    tag: "Wiederkehrend und Vorlagen",
    summary: "Vorlagen",
    description: "Die meistgenutzten zuerst.",
    auth: "session",
    responses: ok("Vorlagen", templateList),
  },
  {
    method: "post",
    path: "/api/templates",
    tag: "Wiederkehrend und Vorlagen",
    summary: "Vorlage anlegen",
    auth: "session",
    body: { schema: templateCreateSchema },
    responses: created("Neue Vorlage", template),
    errors: [404],
  },
  {
    method: "patch",
    path: "/api/templates/{id}",
    tag: "Wiederkehrend und Vorlagen",
    summary: "Vorlage ändern",
    auth: "session",
    path_params: idParam,
    body: { schema: templateUpdateSchema },
    responses: ok("Geänderte Vorlage", template),
  },
  {
    method: "delete",
    path: "/api/templates/{id}",
    tag: "Wiederkehrend und Vorlagen",
    summary: "Vorlage löschen",
    auth: "session",
    path_params: idParam,
    responses: noContent("Gelöscht"),
  },
  {
    method: "post",
    path: "/api/templates/{id}/apply",
    tag: "Wiederkehrend und Vorlagen",
    summary: "Buchung aus Vorlage",
    description: "Legt eine Buchung mit Datum heute an und erhöht `useCount`.",
    auth: "session",
    path_params: idParam,
    body: { schema: templateApplySchema, optional: true },
    responses: created("Angelegt", transactionWritten),
  },

  // --- Belege -------------------------------------------------------------------------------------
  {
    method: "post",
    path: "/api/receipts",
    tag: "Belege",
    summary: "Beleg hochladen",
    description: "Höchstens 60 pro Stunde.",
    auth: "session",
    body: { schema: receiptUploadForm, multipart: true },
    responses: created("Gespeicherter Beleg", receipt),
    errors: [404, 409, 413, 429],
  },
  {
    method: "patch",
    path: "/api/receipts/{id}",
    tag: "Belege",
    summary: "Beleg mit Buchung verknüpfen",
    auth: "session",
    path_params: idParam,
    body: { schema: receiptLinkSchema },
    responses: ok("Beleg", receipt),
    errors: [409],
  },
  {
    method: "delete",
    path: "/api/receipts/{id}",
    tag: "Belege",
    summary: "Beleg löschen",
    description: "Löscht Datei und Datensatz.",
    auth: "session",
    path_params: idParam,
    responses: noContent("Gelöscht"),
  },
  {
    method: "get",
    path: "/api/receipts/{id}/url",
    tag: "Belege",
    summary: "Link zum Beleg",
    description: "Signierte Adresse, 5 Minuten gültig.",
    auth: "session",
    path_params: idParam,
    responses: ok("Link", receiptUrl),
  },

  // --- Übersicht und Auswertung --------------------------------------------------------------------
  {
    method: "get",
    path: "/api/dashboard",
    tag: "Übersicht und Auswertung",
    summary: "Alles für die Übersicht",
    description: "Holt vorher fällige Monatsabschlüsse und wiederkehrende Buchungen nach.",
    auth: "session",
    query: dashboardQuerySchema,
    responses: ok("Übersicht", dashboard),
  },
  {
    method: "get",
    path: "/api/analytics/months",
    tag: "Übersicht und Auswertung",
    summary: "Monatsreihe",
    auth: "session",
    query: monthCountQuerySchema,
    responses: ok("Monate", monthSeries),
  },
  {
    method: "get",
    path: "/api/analytics/daily",
    tag: "Übersicht und Auswertung",
    summary: "Ausgaben pro Tag ohne Fixkosten",
    auth: "session",
    query: monthQuerySchema,
    responses: ok("Tage", dailyVariable),
  },
  {
    method: "get",
    path: "/api/analytics/weekdays",
    tag: "Übersicht und Auswertung",
    summary: "Durchschnitt je Wochentag ohne Fixkosten",
    auth: "session",
    query: monthQuerySchema,
    responses: ok("Wochentage", weekdayAverages),
  },
  {
    method: "get",
    path: "/api/analytics/category-change",
    tag: "Übersicht und Auswertung",
    summary: "Veränderung je Kategorie zum Vormonat",
    auth: "session",
    query: monthQuerySchema,
    responses: ok("Kategorien", categoryChange),
  },

  // --- Sparziele -----------------------------------------------------------------------------------
  {
    method: "get",
    path: "/api/goals",
    tag: "Sparziele",
    summary: "Aktive Sparziele mit Prognose",
    auth: "session",
    responses: ok("Sparziele", goalList),
  },
  {
    method: "post",
    path: "/api/goals",
    tag: "Sparziele",
    summary: "Sparziel anlegen",
    description: "Die Anteile aller Ziele werden neu verteilt. Höchstens 20 aktive Ziele.",
    auth: "session",
    body: { schema: goalCreateSchema },
    responses: created("Neues Sparziel", goal),
    errors: [409],
  },
  {
    method: "patch",
    path: "/api/goals/{id}",
    tag: "Sparziele",
    summary: "Sparziel ändern",
    auth: "session",
    path_params: idParam,
    body: { schema: goalUpdateSchema },
    responses: ok("Sparziel", goal),
  },
  {
    method: "delete",
    path: "/api/goals/{id}",
    tag: "Sparziele",
    summary: "Sparziel archivieren",
    description:
      "Ziel und Überträge bleiben für die Historie; sein Anteil geht an die anderen Ziele.",
    auth: "session",
    path_params: idParam,
    responses: noContent("Archiviert"),
  },
  {
    method: "put",
    path: "/api/goals/shares",
    tag: "Sparziele",
    summary: "Anteile verteilen",
    auth: "session",
    body: { schema: goalSharesSchema },
    responses: ok("Sparziele", goalList),
    errors: [404],
  },
  {
    method: "get",
    path: "/api/goals/transfers",
    tag: "Sparziele",
    summary: "Überträge je abgeschlossenem Monat",
    auth: "session",
    query: monthsQuerySchema,
    responses: ok("Überträge", goalTransfers),
  },

  // --- Prognose, Empfehlungen, Warnungen, Export ---------------------------------------------------
  {
    method: "get",
    path: "/api/forecast",
    tag: "Prognose und Empfehlungen",
    summary: "Prognose",
    description: "Aus den 6 Monaten vor dem laufenden, soweit sie Buchungen haben.",
    auth: "session",
    query: forecastQuerySchema,
    responses: ok("Prognose", forecast),
  },
  {
    method: "get",
    path: "/api/recommendations",
    tag: "Prognose und Empfehlungen",
    summary: "Budget-Empfehlungen",
    auth: "session",
    responses: ok("Empfehlungen", recommendations),
  },
  {
    method: "post",
    path: "/api/recommendations/apply",
    tag: "Prognose und Empfehlungen",
    summary: "Empfehlungen übernehmen",
    description: "Setzt die Budgets ab dem nächsten Monat.",
    auth: "session",
    body: { schema: recommendationApplySchema },
    responses: ok("Budgets des nächsten Monats", budgetMonth),
    errors: [404],
  },
  {
    method: "post",
    path: "/api/recommendations/dismiss",
    tag: "Prognose und Empfehlungen",
    summary: "Empfehlung ausblenden",
    description: "3 Monate lang nicht mehr vorschlagen.",
    auth: "session",
    body: { schema: recommendationDismissSchema },
    responses: ok("Ausgeblendet", recommendationDismissed),
    errors: [404],
  },
  {
    method: "get",
    path: "/api/alerts",
    tag: "Warnungen",
    summary: "Warnungen",
    description: "Neueste zuerst.",
    auth: "session",
    query: alertListQuerySchema,
    responses: ok("Warnungen", alertList),
  },
  {
    method: "post",
    path: "/api/alerts/{id}/ack",
    tag: "Warnungen",
    summary: "Warnung bestätigen",
    description: "„Das war ich“ oder „Gesehen“.",
    auth: "session",
    path_params: idParam,
    responses: ok("Die Warnung", alert),
  },
  {
    method: "post",
    path: "/api/export",
    tag: "Export",
    summary: "Finanzübersicht als PDF oder CSV",
    description: "Höchstens 10 pro Stunde.",
    auth: "session",
    body: { schema: exportSchema },
    responses: { 200: { description: "Die Datei", contentType: ["application/pdf", "text/csv"] } },
    errors: [429],
  },

  // --- Betrieb -------------------------------------------------------------------------------------
  {
    method: "get",
    path: "/api/health",
    tag: "Betrieb",
    summary: "Datenbank und Speicher erreichbar",
    auth: "none",
    responses: ok("Alles erreichbar", health),
    errors: [503],
  },
  {
    method: "post",
    path: "/api/cron/recurring",
    tag: "Betrieb",
    summary: "Fällige wiederkehrende Buchungen anlegen",
    auth: "cron",
    responses: ok("Ergebnis", recurringRun),
  },
  {
    method: "post",
    path: "/api/cron/month-close",
    tag: "Betrieb",
    summary: "Abgeschlossene Monate abschließen",
    description: "Für alle Nutzer; ein zweiter Lauf ändert nichts.",
    auth: "cron",
    responses: ok("Ergebnis", monthCloseRun),
  },
  {
    method: "post",
    path: "/api/cron/cleanup",
    tag: "Betrieb",
    summary: "Aufräumen",
    description:
      "Dateien gelöschter Konten, Protokoll älter als 90 Tage, abgelaufene Sessions und Links.",
    auth: "cron",
    responses: ok("Ergebnis", cleanupRun),
  },
];

/** "PATCH /api/transactions/[id]" for an operation, as the route files are named. */
export function routeKeyOf(operation: Operation): string {
  const routePath = operation.path
    .replace("{path}", "[...all]")
    .replace(/\{(\w+)\}/g, (_, name: string) => `[${name}]`);
  return `${operation.method.toUpperCase()} ${routePath}`;
}
