import { z } from "zod";
import { parseQuery } from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { listAlerts } from "@/server/services/alerts";

const querySchema = z.object({
  open: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const GET = authed(async ({ request, user }) =>
  Response.json(await listAlerts(user.id, parseQuery(request, querySchema))),
);
