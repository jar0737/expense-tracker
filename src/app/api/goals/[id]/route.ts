import { z } from "zod";
import { parseBody } from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { archiveGoal, updateGoal } from "@/server/services/goals";
import { goalNameSchema, targetCentsSchema, targetDateSchema } from "../schemas";

const updateSchema = z
  .strictObject({
    name: goalNameSchema.optional(),
    targetCents: targetCentsSchema.optional(),
    targetDate: targetDateSchema.optional(),
  })
  .refine((input) => Object.keys(input).length > 0);

export const PATCH = authed<{ id: string }>(async ({ request, user, params }) => {
  const input = await parseBody(request, updateSchema);
  return Response.json(await updateGoal(user.id, params.id, input));
});

export const DELETE = authed<{ id: string }>(async ({ user, params }) => {
  await archiveGoal(user.id, params.id);
  return new Response(null, { status: 204 });
});
