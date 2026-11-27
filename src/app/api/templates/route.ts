import { templateCreateSchema } from "@/lib/api/recurring";
import { parseBody } from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { createTemplate, listTemplates } from "@/server/services/templates";

export const GET = authed(async ({ user }) => {
  return Response.json({ items: await listTemplates(user.id), nextCursor: null });
});

export const POST = authed(async ({ request, user }) => {
  const input = await parseBody(request, templateCreateSchema);
  return Response.json(await createTemplate(user.id, input), { status: 201 });
});
