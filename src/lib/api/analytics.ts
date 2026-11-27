import { z } from "zod";
import { monthSchema } from "@/lib/validation";
import { dashboardCategory } from "./categories";
import { alert, cents, color, day, id, month, pct, transaction } from "./common";

// --- Requests ------------------------------------------------------------------------------------

export const dashboardQuerySchema = z.object({
  month: monthSchema.optional().meta({ description: "Ohne Angabe der laufende Monat" }),
});

export const monthCountQuerySchema = z.object({
  count: z.coerce.number().int().min(1).max(24).default(6),
});

// --- Responses -----------------------------------------------------------------------------------

const changePct = z.number().nullable().meta({
  description: "Veränderung zum Vormonat mit einer Nachkommastelle; null, wenn der Vormonat 0 war",
});

export const dashboard = z
  .strictObject({
    month,
    today: day,
    isCurrent: z.boolean(),
    daysInMonth: z.number().int(),
    totals: z.strictObject({
      incomeCents: cents,
      expenseCents: cents,
      budgetCents: cents,
      remainingCents: cents,
      utilizationPct: pct,
    }),
    deltas: z.strictObject({ incomePct: changePct, expensePct: changePct, balancePct: changePct }),
    sparklines: z.strictObject({
      income: z.array(cents),
      expense: z.array(cents),
      balance: z.array(cents),
    }),
    burn: z.strictObject({
      cumulative: z
        .array(cents)
        .meta({ description: "Ausgaben bis einschließlich Tag 1, 2, … bis heute" }),
      planStartCents: cents.meta({ description: "Fixkosten vom 1., Start des Plan-Tempos" }),
      projectedEndCents: cents,
      projectedOverCents: cents,
      dailyPaceCents: cents,
    }),
    categories: z.array(dashboardCategory),
    recent: z.array(transaction).meta({ description: "Die 6 neuesten Buchungen des Monats" }),
    goal: z
      .strictObject({
        id,
        name: z.string(),
        currentCents: cents,
        targetCents: cents,
        targetDate: day,
        projectedReachMonth: month.nullable(),
        lastTransferCents: cents,
      })
      .nullable()
      .meta({ description: "Das Sparziel mit dem größten Anteil; null ohne aktives Ziel" }),
    alerts: z
      .array(alert)
      .meta({ description: "Offene Budget-Warnungen des Monats und alle offenen Anomalien" }),
  })
  .meta({ id: "Dashboard" });

export const monthSeries = z.strictObject({
  requestedCount: z.number().int(),
  availableCount: z.number().int(),
  months: z.array(
    z.strictObject({
      month,
      isCurrent: z.boolean(),
      hasData: z.boolean(),
      incomeCents: cents,
      expenseCents: cents,
      budgetCents: cents,
      balanceCents: cents,
      rolloverCents: cents
        .nullable()
        .meta({ description: "Übertrag des abgeschlossenen Monats; null sonst" }),
    }),
  ),
  averageExpenseCents: cents,
  highestExpenseMonth: z.strictObject({ month, expenseCents: cents }).nullable(),
  rolloverTotalCents: cents,
});

export const dailyVariable = z.strictObject({
  month,
  days: z.array(cents).meta({ description: "Ausgaben ohne Fixkosten, ein Eintrag je Tag" }),
  totalCents: cents,
});

export const weekdayAverages = z.strictObject({
  month,
  weekdays: z.array(
    z.strictObject({
      weekday: z.enum(["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"]),
      totalCents: cents,
      dayCount: z.number().int(),
      averageCents: cents,
    }),
  ),
});

export const categoryChange = z.strictObject({
  month,
  previousMonth: month,
  categories: z.array(
    z.strictObject({
      id,
      name: z.string(),
      color,
      currentCents: cents,
      previousCents: cents,
      changePct: pct.nullable().meta({ description: "null, wenn der Vormonat 0 war" }),
    }),
  ),
});
