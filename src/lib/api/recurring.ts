import { z } from "zod";
import {
  amountCentsSchema,
  bookingDateSchema,
  descriptionSchema,
  frequencySchema,
  idSchema,
  transactionTypeSchema,
} from "@/lib/validation";
import { categoryRef, cents, day, frequency, id, page, transactionType } from "./common";

// --- Requests ------------------------------------------------------------------------------------

export const recurringCreateSchema = z.object({
  type: transactionTypeSchema,
  amountCents: amountCentsSchema,
  description: descriptionSchema,
  categoryId: idSchema,
  frequency: frequencySchema,
  startDate: bookingDateSchema,
  endDate: z.iso.date().nullable().optional(),
});

export const recurringUpdateSchema = z
  .object({
    amountCents: amountCentsSchema.optional(),
    description: descriptionSchema.optional(),
    categoryId: idSchema.optional(),
    frequency: frequencySchema.optional(),
    endDate: z.iso.date().nullable().optional(),
    paused: z
      .boolean()
      .optional()
      .meta({ description: "Pausieren oder fortsetzen; verpasste Termine werden nicht nachgeholt" }),
  })
  .refine((input) => Object.keys(input).length > 0);

export const templateCreateSchema = z.object({
  name: z.string().trim().min(1).max(60),
  type: transactionTypeSchema,
  amountCents: amountCentsSchema,
  categoryId: idSchema,
  description: descriptionSchema.optional().meta({ description: "Ohne Angabe der Name" }),
});

export const templateUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(60).optional(),
    amountCents: amountCentsSchema.optional(),
    categoryId: idSchema.optional(),
    description: descriptionSchema.optional(),
  })
  .refine((input) => Object.keys(input).length > 0);

export const templateApplySchema = z.object({
  amountCents: amountCentsSchema
    .optional()
    .meta({ description: "Anderer Betrag als in der Vorlage; der Body darf auch fehlen" }),
});

// --- Responses -----------------------------------------------------------------------------------

export const recurringRule = z
  .strictObject({
    id,
    type: transactionType,
    amountCents: cents,
    description: z.string(),
    frequency,
    startDate: day,
    endDate: day.nullable(),
    nextRunDate: day,
    paused: z.boolean(),
    category: categoryRef,
  })
  .meta({ id: "RecurringRule" });

export const recurringList = page(recurringRule);

export const template = z
  .strictObject({
    id,
    name: z.string(),
    type: transactionType,
    amountCents: cents,
    description: z.string(),
    useCount: z.number().int(),
    category: categoryRef,
  })
  .meta({ id: "Template" });

export const templateList = page(template);
