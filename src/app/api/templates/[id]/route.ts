import { templateUpdateSchema } from "@/lib/api/recurring";
import { parseBody } from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { deleteTemplate, updateTemplate } from "@/server/services/templates";

export const PATCH = authed<{ id: string }>(async ({ request, user, params }) => {
  const input = await parseBody(request, templateUpdateSchema);
  return Response.json(await updateTemplate(user.id, params.id, input));
});

export const DELETE = authed<{ id: string }>(async ({ user, params }) => {
  await deleteTemplate(user.id, params.id);
  return new Response(null, { status: 204 });
});
