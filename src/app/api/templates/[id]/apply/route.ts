import { z } from "zod";
import { amountCentsSchema, parseOptionalBody } from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { applyTemplate } from "@/server/services/templates";

const applySchema = z.object({ amountCents: amountCentsSchema.optional() });

export const POST = authed<{ id: string }>(async ({ request, user, params }) => {
  const input = await parseOptionalBody(request, applySchema);
  return Response.json(await applyTemplate(user.id, params.id, input), { status: 201 });
});
