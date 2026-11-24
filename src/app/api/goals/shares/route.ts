import { z } from "zod";
import { idSchema, parseBody } from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { setShares } from "@/server/services/goals";

const sharesSchema = z.object({
  shares: z
    .array(z.object({ goalId: idSchema, sharePct: z.number().int().min(0).max(100) }))
    .min(1)
    .max(20),
});

export const PUT = authed(async ({ request, user }) => {
  const { shares } = await parseBody(request, sharesSchema);
  return Response.json(await setShares(user.id, shares));
});
