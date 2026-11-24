import { z } from "zod";
import { parseBody } from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { updateSettings } from "@/server/services/profile";

const settingsSchema = z
  .strictObject({
    anomalyEnabled: z.boolean().optional(),
    anomalyCount: z.number().int().min(2).max(20).optional(),
    anomalyMinCents: z.number().int().min(1_000).max(100_000).optional(),
    anomalyWindowHours: z.literal([24, 72, 168]).optional(),
  })
  .refine((input) => Object.keys(input).length > 0);

export const PATCH = authed(async ({ request, user }) => {
  const input = await parseBody(request, settingsSchema);
  return Response.json(await updateSettings(user.id, input));
});
