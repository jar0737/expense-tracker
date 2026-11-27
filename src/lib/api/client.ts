/**
 * Typed access to the API from the browser. The types come from the contract schemas in this
 * folder (type imports only, so no schema code reaches the bundle); errors arrive as ApiError
 * with the German message of the server.
 */
import type { z } from "zod";
import type { profile } from "./account";
import type { alertList } from "./alerts";
import type {
  categoryChange,
  dailyVariable,
  dashboard,
  monthSeries,
  weekdayAverages,
} from "./analytics";
import type { budgetHistory, budgetMonth, categoryList, categoryWithBudget } from "./categories";
import type { alert, transaction } from "./common";
import type { forecast, recommendationDismissed, recommendations } from "./forecast";
import type { goal, goalList, goalTransfers } from "./goals";
import type { receipt, receiptUrl } from "./receipts";
import type { recurringList, recurringRule, template, templateList } from "./recurring";
import type {
  transactionBulkCreated,
  transactionDeleted,
  transactionList,
  transactionSummary,
  transactionUpdated,
  transactionWritten,
} from "./transactions";

export type Profile = z.infer<typeof profile>;
export type Dashboard = z.infer<typeof dashboard>;
export type MonthSeries = z.infer<typeof monthSeries>;
export type DailyVariable = z.infer<typeof dailyVariable>;
export type WeekdayAverages = z.infer<typeof weekdayAverages>;
export type CategoryChange = z.infer<typeof categoryChange>;
export type Category = z.infer<typeof categoryWithBudget>;
export type CategoryList = z.infer<typeof categoryList>;
export type BudgetMonth = z.infer<typeof budgetMonth>;
export type BudgetHistory = z.infer<typeof budgetHistory>;
export type Transaction = z.infer<typeof transaction>;
export type TransactionList = z.infer<typeof transactionList>;
export type TransactionSummary = z.infer<typeof transactionSummary>;
export type TransactionWritten = z.infer<typeof transactionWritten>;
export type TransactionUpdated = z.infer<typeof transactionUpdated>;
export type TransactionDeleted = z.infer<typeof transactionDeleted>;
export type TransactionBulkCreated = z.infer<typeof transactionBulkCreated>;
export type Alert = z.infer<typeof alert>;
export type AlertList = z.infer<typeof alertList>;
export type RecurringRule = z.infer<typeof recurringRule>;
export type RecurringList = z.infer<typeof recurringList>;
export type Template = z.infer<typeof template>;
export type TemplateList = z.infer<typeof templateList>;
export type Receipt = z.infer<typeof receipt>;
export type ReceiptUrl = z.infer<typeof receiptUrl>;
export type Goal = z.infer<typeof goal>;
export type GoalList = z.infer<typeof goalList>;
export type GoalTransfers = z.infer<typeof goalTransfers>;
export type Forecast = z.infer<typeof forecast>;
export type Recommendations = z.infer<typeof recommendations>;
export type RecommendationDismissed = z.infer<typeof recommendationDismissed>;

const NETWORK_MESSAGE = "Keine Verbindung. Bitte prüfe dein Internet und versuche es noch einmal.";
const FALLBACK_MESSAGE = "Etwas ist schiefgelaufen. Bitte versuche es später noch einmal.";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }

  /** The message of a field from a VALIDATION_ERROR, by its path such as "amountCents". */
  fieldMessage(path: string): string | undefined {
    if (!Array.isArray(this.details)) return undefined;
    const issue = this.details.find(
      (item): item is { path: string; message: string } =>
        typeof item === "object" && item !== null && "path" in item && item.path === path,
    );
    return issue?.message;
  }
}

/** Where the app sends the user for a missing session or an unconfirmed address. */
function redirectFor(error: ApiError): string | null {
  if (typeof window === "undefined") return null;
  if (error.status === 401) {
    const next = window.location.pathname + window.location.search;
    return `/anmelden?weiter=${encodeURIComponent(next)}`;
  }
  if (error.status === 403 && error.code === "EMAIL_NOT_VERIFIED") return "/email-bestaetigen";
  return null;
}

type Query = Record<string, string | number | boolean | null | undefined>;

function withQuery(path: string, query?: Query): string {
  if (!query) return path;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== "") params.set(key, String(value));
  }
  const text = params.toString();
  return text ? `${path}?${text}` : path;
}

export interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  query?: Query;
  /** JSON body; a FormData body is sent as multipart. */
  body?: unknown;
  signal?: AbortSignal;
  /** Leave the 401 and 403 redirects out, as on the login page itself. */
  noRedirect?: boolean;
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", query, body, signal, noRedirect } = options;
  const isForm = typeof FormData !== "undefined" && body instanceof FormData;
  let response: Response;
  try {
    response = await fetch(withQuery(path, query), {
      method,
      signal,
      credentials: "same-origin",
      headers: body === undefined || isForm ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiError(0, "NETWORK", NETWORK_MESSAGE);
  }

  if (response.status === 204) return undefined as T;
  const payload: unknown = await response.json().catch(() => null);
  if (response.ok) return payload as T;

  const body_ =
    typeof payload === "object" && payload !== null && "error" in payload
      ? (payload.error as { code?: string; message?: string; details?: unknown })
      : {};
  const error = new ApiError(
    response.status,
    body_.code ?? "ERROR",
    body_.message ?? FALLBACK_MESSAGE,
    body_.details,
  );
  const target = noRedirect ? null : redirectFor(error);
  if (target) window.location.assign(target);
  throw error;
}

/** The German message of any error, for a toast or an error line. */
export function messageOf(error: unknown): string {
  return error instanceof ApiError ? error.message : FALLBACK_MESSAGE;
}
