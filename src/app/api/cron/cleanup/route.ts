import { cronRoute } from "@/server/auth/cron";
import { cleanUp } from "@/server/jobs/cleanup";

export const POST = cronRoute(async () => Response.json(await cleanUp()));
