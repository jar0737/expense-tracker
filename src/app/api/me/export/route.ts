import { berlinDay } from "@/lib/dates";
import { authed } from "@/server/auth/route";
import { exportUserData } from "@/server/services/account";
import { enforceRateLimit, rateLimitKey } from "@/server/services/rate-limit";

const DATA_EXPORT_LIMIT = { limit: 5, windowMs: 60 * 60 * 1000 };

export const POST = authed(async ({ user }) => {
  await enforceRateLimit(rateLimitKey("data-export", user.id), DATA_EXPORT_LIMIT);

  const data = await exportUserData(user.id);
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="meine-daten-${berlinDay(new Date())}.json"`,
      "cache-control": "no-store",
    },
  });
});
