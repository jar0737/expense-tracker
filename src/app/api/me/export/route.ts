import { berlinDay } from "@/lib/dates";
import { authed } from "@/server/auth/route";
import { limitAction } from "@/server/rate-limits";
import { exportUserData } from "@/server/services/account";

export const POST = authed(async ({ request, user }) => {
  await limitAction(request, "data-export", user.id);

  const data = await exportUserData(user.id);
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="meine-daten-${berlinDay(new Date())}.json"`,
      "cache-control": "no-store",
    },
  });
});
