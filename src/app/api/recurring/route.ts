import { recurringCreateSchema } from "@/lib/api/recurring";
import { parseBody } from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { createRecurringRule, listRecurringRules } from "@/server/services/recurring";

export const GET = authed(async ({ user }) => {
  return Response.json({ items: await listRecurringRules(user.id), nextCursor: null });
});

export const POST = authed(async ({ request, user }) => {
  const input = await parseBody(request, recurringCreateSchema);
  return Response.json(await createRecurringRule(user.id, input), { status: 201 });
});
