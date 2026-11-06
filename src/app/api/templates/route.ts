import { z } from "zod";
import {
  amountCentsSchema,
  descriptionSchema,
  idSchema,
  parseBody,
  transactionTypeSchema,
} from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { createTemplate, listTemplates } from "@/server/services/templates";

const createSchema = z.object({
  name: z.string().trim().min(1).max(60),
  type: transactionTypeSchema,
  amountCents: amountCentsSchema,
  categoryId: idSchema,
  description: descriptionSchema.optional(),
});

export const GET = authed(async ({ user }) => {
  return Response.json({ items: await listTemplates(user.id), nextCursor: null });
});

export const POST = authed(async ({ request, user }) => {
  const input = await parseBody(request, createSchema);
  return Response.json(await createTemplate(user.id, input), { status: 201 });
});
