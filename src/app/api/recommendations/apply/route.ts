import { z } from "zod";
import { centsSchema, idSchema, parseBody } from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { applyRecommendations } from "@/server/services/recommendations";

const applySchema = z.object({
  items: z
    .array(z.object({ categoryId: idSchema, amountCents: centsSchema }))
    .min(1)
    .max(100)
    .refine((items) => new Set(items.map((item) => item.categoryId)).size === items.length, {
      message: "Jede Kategorie darf nur einmal vorkommen.",
    }),
});

export const POST = authed(async ({ request, user }) => {
  const { items } = await parseBody(request, applySchema);
  return Response.json(await applyRecommendations(user.id, items));
});
