import { z } from "zod";
import { idSchema, parseBody } from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { dismissRecommendation } from "@/server/services/recommendations";

const dismissSchema = z.object({ categoryId: idSchema });

export const POST = authed(async ({ request, user }) => {
  const { categoryId } = await parseBody(request, dismissSchema);
  return Response.json(await dismissRecommendation(user.id, categoryId));
});
