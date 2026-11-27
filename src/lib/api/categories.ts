import { z } from "zod";
import { CATEGORY_COLORS, INCOME_COLOR } from "@/lib/palette";
import { centsSchema, idSchema } from "@/lib/validation";
import { budgetStatus, cents, color, id, month, page, pct, timestamp } from "./common";

const kindSchema = z.enum(["EXPENSE", "INCOME"]);
const colorSchema = z.enum([...CATEGORY_COLORS, INCOME_COLOR]);

// --- Requests ------------------------------------------------------------------------------------

export const categoryListQuerySchema = z.object({ kind: kindSchema.optional() });

export const categoryCreateSchema = z.object({
  name: z.string().trim().min(1).max(50),
  kind: kindSchema,
  color: colorSchema.optional().meta({ description: "Ohne Angabe die nächste freie Farbe" }),
  budgetCents: centsSchema
    .optional()
    .meta({ description: "Nur für Ausgaben; gilt ab diesem Monat" }),
});

export const categoryUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(50).optional(),
    color: colorSchema.optional(),
    sortOrder: z.number().int().min(0).max(10_000).optional(),
  })
  .refine((input) => Object.keys(input).length > 0);

export const categoryDeleteQuerySchema = z.object({
  moveTo: idSchema.optional().meta({
    description:
      "Kategorie, in die Buchungen, Regeln und Vorlagen umziehen; Pflicht, wenn es welche gibt",
  }),
});

export const budgetPutSchema = z.object({
  items: z
    .array(z.object({ categoryId: idSchema, amountCents: centsSchema }))
    .max(200)
    .refine((items) => new Set(items.map((item) => item.categoryId)).size === items.length),
});

export const budgetHistoryQuerySchema = z.object({
  months: z.coerce.number().int().min(1).max(24).default(6),
});

// --- Responses -----------------------------------------------------------------------------------

const categoryFields = {
  id,
  name: z.string(),
  color,
  kind: kindSchema,
  sortOrder: z.number().int(),
  archivedAt: timestamp.nullable(),
};

export const categoryWithBudget = z
  .strictObject({
    ...categoryFields,
    budgetCents: cents.meta({ description: "Budget des laufenden Monats, 0 ohne Budget" }),
  })
  .meta({ id: "Category" });

export const categoryUpdated = z.strictObject(categoryFields);

export const categoryList = page(categoryWithBudget);

const budgetCategoryFields = {
  id,
  name: z.string(),
  color,
  budgetCents: cents,
  spentCents: cents,
  utilizationPct: pct,
  status: budgetStatus,
};

export const budgetMonth = z
  .strictObject({
    month,
    totalCents: cents.meta({ description: "Gesamtziel, ohne Gesamtziel die Summe der Budgets" }),
    assignedCents: cents,
    freeCents: cents
      .nullable()
      .meta({ description: "Gesamtziel minus verteilte Budgets; null ohne Gesamtziel" }),
    spentCents: cents,
    warnThresholdPct: pct,
    categories: z.array(
      z.strictObject({
        ...budgetCategoryFields,
        budgetSharePct: pct.meta({ description: "Anteil am verteilten Budget" }),
      }),
    ),
  })
  .meta({ id: "BudgetMonth" });

export const budgetHistory = z.strictObject({
  months: z.array(month),
  categories: z.array(
    z.strictObject({
      id,
      name: z.string(),
      color,
      utilizationPct: z
        .array(pct.nullable())
        .meta({ description: "Je Monat; null, wenn in dem Monat kein Budget galt" }),
    }),
  ),
});

/** The categories of the dashboard: as in the budget view, with the share of all expenses. */
export const dashboardCategory = z.strictObject({
  ...budgetCategoryFields,
  sharePct: pct.meta({ description: "Anteil an allen Ausgaben des Monats" }),
});
