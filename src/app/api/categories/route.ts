import { z } from "zod";
import { CATEGORY_COLORS, INCOME_COLOR } from "@/lib/palette";
import { centsSchema, parseBody, parseQuery } from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { createCategory, listCategories } from "@/server/services/categories";

const kindSchema = z.enum(["EXPENSE", "INCOME"]);

const querySchema = z.object({ kind: kindSchema.optional() });

const createSchema = z.object({
  name: z.string().trim().min(1).max(50),
  kind: kindSchema,
  color: z.enum([...CATEGORY_COLORS, INCOME_COLOR]).optional(),
  budgetCents: centsSchema.optional(),
});

export const GET = authed(async ({ request, user }) => {
  const { kind } = parseQuery(request, querySchema);
  return Response.json({ items: await listCategories(user.id, kind), nextCursor: null });
});

export const POST = authed(async ({ request, user }) => {
  const input = await parseBody(request, createSchema);
  return Response.json(await createCategory(user.id, input), { status: 201 });
});
