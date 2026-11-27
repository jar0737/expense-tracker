import { exportSchema } from "@/lib/api/export";
import { parseBody } from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { limitAction } from "@/server/rate-limits";
import { createExport } from "@/server/services/export";

export const POST = authed(async ({ request, user }) => {
  const options = await parseBody(request, exportSchema);
  await limitAction(request, "export", user.id);

  const { fileName, contentType, content } = await createExport(user.id, options);
  return new Response(content, {
    headers: {
      "content-type": contentType,
      "content-disposition": `attachment; filename="${fileName}"`,
      "cache-control": "no-store",
    },
  });
});
