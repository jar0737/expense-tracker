import { z } from "zod";
import { CATEGORY_COLORS, INCOME_COLOR } from "@/lib/palette";
import { idSchema, parseBody, parseQuery } from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { deleteCategory, updateCategory } from "@/server/services/categories";

const updateSchema = z
  .object({
    name: z.string().trim().min(1).max(50).optional(),
    color: z.enum([...CATEGORY_COLORS, INCOME_COLOR]).optional(),
    sortOrder: z.number().int().min(0).max(10_000).optional(),
  })
  .refine((input) => Object.keys(input).length > 0);

const deleteQuerySchema = z.object({ moveTo: idSchema.optional() });

export const PATCH = authed<{ id: string }>(async ({ request, user, params }) => {
  const input = await parseBody(request, updateSchema);
  return Response.json(await updateCategory(user.id, params.id, input));
});

export const DELETE = authed<{ id: string }>(async ({ request, user, params }) => {
  const { moveTo } = parseQuery(request, deleteQuerySchema);
  await deleteCategory(user.id, params.id, moveTo);
  return new Response(null, { status: 204 });
});
