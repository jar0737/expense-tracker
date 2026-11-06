import { z } from "zod";
import {
  amountCentsSchema,
  descriptionSchema,
  frequencySchema,
  idSchema,
  parseBody,
} from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { deleteRecurringRule, updateRecurringRule } from "@/server/services/recurring";

const updateSchema = z
  .object({
    amountCents: amountCentsSchema.optional(),
    description: descriptionSchema.optional(),
    categoryId: idSchema.optional(),
    frequency: frequencySchema.optional(),
    endDate: z.iso.date().nullable().optional(),
    paused: z.boolean().optional(),
  })
  .refine((input) => Object.keys(input).length > 0);

export const PATCH = authed<{ id: string }>(async ({ request, user, params }) => {
  const input = await parseBody(request, updateSchema);
  return Response.json(await updateRecurringRule(user.id, params.id, input));
});

export const DELETE = authed<{ id: string }>(async ({ user, params }) => {
  await deleteRecurringRule(user.id, params.id);
  return new Response(null, { status: 204 });
});
