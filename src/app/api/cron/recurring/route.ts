import { cronRoute } from "@/server/auth/cron";
import { materializeDue } from "@/server/jobs/recurring";

export const POST = cronRoute(async () => {
  return Response.json({ created: await materializeDue() });
});
