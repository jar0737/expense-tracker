import { z } from "zod";
import {
  amountCentsSchema,
  bookingDateSchema,
  descriptionSchema,
  frequencySchema,
  idSchema,
  monthSchema,
  noteSchema,
  transactionTypeSchema,
} from "@/lib/validation";
import {
  alert,
  budgetStatus,
  cents,
  id,
  month,
  monthClosedWarning,
  page,
  pct,
  transaction,
} from "./common";

export const MAX_BULK_ITEMS = 100;

// --- Requests ------------------------------------------------------------------------------------

export const transactionInputSchema = z
  .object({
    type: transactionTypeSchema,
    amountCents: amountCentsSchema,
    date: bookingDateSchema.meta({
      description: "Tag (YYYY-MM-DD) oder Zeitpunkt mit Zeitzone, höchstens 1 Jahr voraus",
    }),
    description: descriptionSchema,
    categoryId: idSchema,
    note: noteSchema.optional(),
    recurring: z
      .object({ frequency: frequencySchema })
      .nullable()
      .optional()
      .meta({ description: "Gesetzt: Es entsteht eine wiederkehrende Buchung, die erste sofort" }),
  })
  .meta({ id: "TransactionInput" });

export const transactionListQuerySchema = z.object({
  month: monthSchema.optional(),
  categoryId: idSchema.optional(),
  type: transactionTypeSchema.optional(),
  recurring: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
  q: z.string().max(120).optional().meta({
    description:
      "Sucht in Beschreibung, Notiz und Kategorie, nach Betrag („64,30“) und Tag („12.10.2026“)",
  }),
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const transactionUpdateSchema = transactionInputSchema
  .omit({ recurring: true })
  .partial()
  .refine((input) => Object.keys(input).length > 0)
  .meta({ id: "TransactionUpdate" });

export const transactionBulkSchema = z.object({
  items: z
    .array(z.unknown())
    .min(1)
    .max(MAX_BULK_ITEMS)
    .meta({ description: "Bis zu 100 Einträge wie bei POST /api/transactions" }),
});

export const monthQuerySchema = z.object({ month: monthSchema });

// --- Responses -----------------------------------------------------------------------------------

export const budgetImpact = z
  .strictObject({
    categoryId: id,
    spentCents: cents,
    budgetCents: cents,
    utilizationPct: pct,
    status: budgetStatus,
  })
  .meta({ id: "BudgetImpact" });

export const transactionWritten = z
  .strictObject({
    transaction,
    budgetImpact: budgetImpact.nullable().meta({ description: "Nur bei Ausgaben" }),
    alerts: z
      .array(alert)
      .meta({ description: "Warnungen, die durch diese Buchung entstanden sind" }),
  })
  .meta({ id: "TransactionWritten" });

export const transactionUpdated = transactionWritten
  .extend({ warning: monthClosedWarning })
  .meta({ id: "TransactionUpdated" });

export const transactionDeleted = z.strictObject({ warning: monthClosedWarning });

export const transactionBulkCreated = z.strictObject({
  count: z.number().int(),
  items: z.array(transaction),
  alerts: z.array(alert),
});

export const transactionList = page(transaction);

export const transactionSummary = z.strictObject({
  month,
  count: z.number().int(),
  incomeCents: cents,
  expenseCents: cents,
  balanceCents: cents,
  expensePerDayCents: z.array(cents).meta({ description: "Ein Eintrag je Tag des Monats" }),
  averageDailyVariableCents: cents.meta({ description: "Ohne Fixkosten, bis heute" }),
});
