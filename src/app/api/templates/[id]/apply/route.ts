import { templateApplySchema } from "@/lib/api/recurring";
import { parseOptionalBody } from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { applyTemplate } from "@/server/services/templates";

export const POST = authed<{ id: string }>(async ({ request, user, params }) => {
  const input = await parseOptionalBody(request, templateApplySchema);
  return Response.json(await applyTemplate(user.id, params.id, input), { status: 201 });
});
