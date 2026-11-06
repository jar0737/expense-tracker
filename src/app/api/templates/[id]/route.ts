import { z } from "zod";
import { amountCentsSchema, descriptionSchema, idSchema, parseBody } from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { deleteTemplate, updateTemplate } from "@/server/services/templates";

const updateSchema = z
  .object({
    name: z.string().trim().min(1).max(60).optional(),
    amountCents: amountCentsSchema.optional(),
    categoryId: idSchema.optional(),
    description: descriptionSchema.optional(),
  })
  .refine((input) => Object.keys(input).length > 0);

export const PATCH = authed<{ id: string }>(async ({ request, user, params }) => {
  const input = await parseBody(request, updateSchema);
  return Response.json(await updateTemplate(user.id, params.id, input));
});

export const DELETE = authed<{ id: string }>(async ({ user, params }) => {
  await deleteTemplate(user.id, params.id);
  return new Response(null, { status: 204 });
});
