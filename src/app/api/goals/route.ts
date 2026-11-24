import { z } from "zod";
import { amountCentsSchema, parseBody } from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { createGoal, listGoals } from "@/server/services/goals";
import { goalNameSchema, targetCentsSchema, targetDateSchema } from "./schemas";

const createSchema = z.strictObject({
  name: goalNameSchema,
  targetCents: targetCentsSchema,
  targetDate: targetDateSchema,
  startCents: amountCentsSchema.or(z.literal(0)).optional(),
});

export const GET = authed(async ({ user }) => Response.json(await listGoals(user.id)));

export const POST = authed(async ({ request, user }) => {
  const input = await parseBody(request, createSchema);
  return Response.json(await createGoal(user.id, input), { status: 201 });
});
