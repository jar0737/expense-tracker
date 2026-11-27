import { z } from "zod";
import { centsSchema } from "@/lib/validation";
import { cents, id, pct } from "./common";

// --- Requests ------------------------------------------------------------------------------------

/** Text that counts as missing when it is empty. */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .transform((value) => value || null)
    .optional()
    .meta({ description: "Leerer Text oder null löscht den Wert" });

export const profileUpdateSchema = z
  .strictObject({
    firstName: optionalText(60),
    lastName: optionalText(60),
    accountNotes: optionalText(2000),
  })
  .refine((input) => Object.keys(input).length > 0);

export const accountDeleteSchema = z.object({
  confirm: z.literal("LÖSCHEN"),
  password: z.string().min(1).max(128),
});

export const settingsUpdateSchema = z
  .strictObject({
    theme: z.enum(["DARK", "LIGHT", "SYSTEM"]).optional(),
    showHelp: z.boolean().optional(),
    warnThresholdPct: z.number().int().min(50).max(100).multipleOf(5).optional(),
    monthlyTotalCents: centsSchema
      .nullable()
      .optional()
      .meta({ description: "Gesamtziel für alle Budgets; null ohne Gesamtziel" }),
    anomalyEnabled: z.boolean().optional(),
    anomalyCount: z.number().int().min(2).max(20).optional(),
    anomalyMinCents: z.number().int().min(1_000).max(100_000).optional(),
    anomalyWindowHours: z.literal([24, 72, 168]).optional(),
  })
  .refine((input) => Object.keys(input).length > 0);

// --- Responses -----------------------------------------------------------------------------------

export const profile = z
  .strictObject({
    user: z.strictObject({
      id,
      email: z.email(),
      name: z.string(),
      firstName: z.string().nullable(),
      lastName: z.string().nullable(),
      accountNotes: z.string().nullable(),
    }),
    settings: z.strictObject({
      theme: z.enum(["DARK", "LIGHT", "SYSTEM"]),
      showHelp: z.boolean(),
      warnThresholdPct: pct,
      anomalyEnabled: z.boolean(),
      anomalyCount: z.number().int(),
      anomalyMinCents: cents,
      anomalyWindowHours: z.number().int(),
      monthlyTotalCents: cents.nullable(),
    }),
  })
  .meta({ id: "Profile" });

/**
 * The data export (GDPR Art. 20) is a file of everything stored about the user. Its sections
 * mirror the database tables and are described loosely on purpose.
 */
export const dataExport = z.strictObject({
  exportedAt: z.iso.datetime(),
  profile: z.record(z.string(), z.unknown()),
  settings: z.record(z.string(), z.unknown()),
  categories: z.array(z.record(z.string(), z.unknown())),
  budgets: z.array(z.record(z.string(), z.unknown())),
  transactions: z.array(z.record(z.string(), z.unknown())),
  recurringRules: z.array(z.record(z.string(), z.unknown())),
  templates: z.array(z.record(z.string(), z.unknown())),
  goals: z.array(z.record(z.string(), z.unknown())),
  savingsTransfers: z.array(z.record(z.string(), z.unknown())),
  monthCloses: z.array(z.record(z.string(), z.unknown())),
  alerts: z.array(z.record(z.string(), z.unknown())),
  recommendationDismissals: z.array(z.record(z.string(), z.unknown())),
  receipts: z
    .array(z.record(z.string(), z.unknown()))
    .meta({ description: "Mit `url` zum Herunterladen, 24 Stunden gültig" }),
});
