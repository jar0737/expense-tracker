import { goalUpdateSchema } from "@/lib/api/goals";
import { parseBody } from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { archiveGoal, updateGoal } from "@/server/services/goals";

export const PATCH = authed<{ id: string }>(async ({ request, user, params }) => {
  const input = await parseBody(request, goalUpdateSchema);
  return Response.json(await updateGoal(user.id, params.id, input));
});

export const DELETE = authed<{ id: string }>(async ({ user, params }) => {
  await archiveGoal(user.id, params.id);
  return new Response(null, { status: 204 });
});
