import { categoryCreateSchema, categoryListQuerySchema } from "@/lib/api/categories";
import { parseBody, parseQuery } from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { createCategory, listCategories } from "@/server/services/categories";

export const GET = authed(async ({ request, user }) => {
  const { kind } = parseQuery(request, categoryListQuerySchema);
  return Response.json({ items: await listCategories(user.id, kind), nextCursor: null });
});

export const POST = authed(async ({ request, user }) => {
  const input = await parseBody(request, categoryCreateSchema);
  return Response.json(await createCategory(user.id, input), { status: 201 });
});
