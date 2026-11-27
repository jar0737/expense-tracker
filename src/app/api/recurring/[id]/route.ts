import { recurringUpdateSchema } from "@/lib/api/recurring";
import { parseBody } from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { deleteRecurringRule, updateRecurringRule } from "@/server/services/recurring";

export const PATCH = authed<{ id: string }>(async ({ request, user, params }) => {
  const input = await parseBody(request, recurringUpdateSchema);
  return Response.json(await updateRecurringRule(user.id, params.id, input));
});

export const DELETE = authed<{ id: string }>(async ({ user, params }) => {
  await deleteRecurringRule(user.id, params.id);
  return new Response(null, { status: 204 });
});
