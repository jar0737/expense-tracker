import { cronRoute } from "@/server/auth/cron";
import { closeDueMonths } from "@/server/jobs/month-close";

export const POST = cronRoute(async () => {
  return Response.json({ closed: await closeDueMonths() });
});
