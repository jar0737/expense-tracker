import { categoryDeleteQuerySchema, categoryUpdateSchema } from "@/lib/api/categories";
import { parseBody, parseQuery } from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { deleteCategory, updateCategory } from "@/server/services/categories";

export const PATCH = authed<{ id: string }>(async ({ request, user, params }) => {
  const input = await parseBody(request, categoryUpdateSchema);
  return Response.json(await updateCategory(user.id, params.id, input));
});

export const DELETE = authed<{ id: string }>(async ({ request, user, params }) => {
  const { moveTo } = parseQuery(request, categoryDeleteQuerySchema);
  await deleteCategory(user.id, params.id, moveTo);
  return new Response(null, { status: 204 });
});
