import { goalCreateSchema } from "@/lib/api/goals";
import { parseBody } from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { createGoal, listGoals } from "@/server/services/goals";

export const GET = authed(async ({ user }) => Response.json(await listGoals(user.id)));

export const POST = authed(async ({ request, user }) => {
  const input = await parseBody(request, goalCreateSchema);
  return Response.json(await createGoal(user.id, input), { status: 201 });
});
