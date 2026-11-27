import { alertListQuerySchema } from "@/lib/api/alerts";
import { parseQuery } from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { listAlerts } from "@/server/services/alerts";

export const GET = authed(async ({ request, user }) =>
  Response.json(await listAlerts(user.id, parseQuery(request, alertListQuerySchema))),
);
