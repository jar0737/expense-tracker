/**
 * Shared pieces of the API contract. Request schemas are the ones the routes validate with;
 * response schemas describe what the routes send and are checked against real answers in
 * tests/app/api/contract.test.ts. docs/openapi.yaml is generated from both (pnpm openapi).
 *
 * Response objects are strict: a field the service sends but the contract does not name
 * fails the contract test, so the documentation cannot fall behind.
 */
import { z } from "zod";

export const id = z
  .string()
  .meta({ description: "ID eines Objekts", example: "cmwz4srti0002sojm3yyemnjf" });
export const month = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
  .meta({ description: "Monat als YYYY-MM, in Europe/Berlin", example: "2026-10" });
export const day = z.iso
  .date()
  .meta({ description: "Tag als YYYY-MM-DD, in Europe/Berlin", example: "2026-10-12" });
export const timestamp = z.iso
  .datetime()
  .meta({ description: "Zeitpunkt in UTC", example: "2026-10-12T08:00:00.000Z" });
export const cents = z.number().int().meta({ description: "Betrag in Cent", example: 2450 });
export const pct = z
  .number()
  .int()
  .meta({ description: "Prozent, ganzzahlig gerundet", example: 84 });
export const color = z.string().meta({ example: "#C98500" });

export const transactionType = z.enum(["EXPENSE", "INCOME"]);
export const frequency = z.enum(["WEEKLY", "MONTHLY", "QUARTERLY", "YEARLY"]);
export const budgetStatus = z.enum(["OK", "WARN", "FULL", "OVER"]).meta({
  id: "BudgetStatus",
  description: "OK, WARN ab der Warnschwelle, FULL genau ausgeschöpft, OVER überschritten",
});

/** `{ items, nextCursor }` as every list answers. */
export function page<T extends z.ZodType>(item: T) {
  return z.strictObject({
    items: z.array(item),
    nextCursor: z.string().nullable().meta({ description: "Für die nächste Seite; null am Ende" }),
  });
}

export const errorBody = z
  .strictObject({
    error: z.strictObject({
      code: z.string().meta({ example: "NOT_FOUND" }),
      message: z
        .string()
        .meta({ description: "Für Nutzer, auf Deutsch", example: "Buchung nicht gefunden." }),
      details: z
        .unknown()
        .optional()
        .meta({ description: "Je nach Fehler, etwa die Felder einer ungültigen Eingabe" }),
    }),
  })
  .meta({ id: "Error" });

export const categoryRef = z
  .strictObject({ id, name: z.string(), color })
  .meta({ id: "CategoryRef" });

export const transaction = z
  .strictObject({
    id,
    type: transactionType,
    amountCents: cents,
    date: day,
    bookedAt: timestamp,
    month,
    description: z.string(),
    note: z.string().nullable(),
    category: categoryRef,
    isRecurring: z.boolean(),
    hasReceipt: z.boolean(),
    flagged: z
      .boolean()
      .meta({ description: "Teil einer offenen Warnung zu ungewöhnlichen Ausgaben" }),
  })
  .meta({ id: "Transaction" });

export const alert = z
  .strictObject({
    id,
    kind: z.enum(["BUDGET_THRESHOLD", "BUDGET_EXCEEDED", "ANOMALY"]),
    month,
    categoryId: id.nullable(),
    transactionIds: z.array(id),
    message: z.string().meta({ description: "Fertiger Text auf Deutsch" }),
    createdAt: timestamp,
    acknowledged: z.boolean(),
  })
  .meta({ id: "Alert" });

export const monthClosedWarning = z
  .literal("MONTH_CLOSED")
  .optional()
  .meta({ description: "Der Monat ist abgeschlossen; sein Übertrag bleibt unverändert" });
