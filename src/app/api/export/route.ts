import { z } from "zod";
import { parseBody } from "@/lib/validation";
import { authed } from "@/server/auth/route";
import { limitAction } from "@/server/rate-limits";
import { createExport } from "@/server/services/export";

const exportSchema = z.object({
  format: z.enum(["pdf", "csv"]),
  include: z
    .strictObject({
      forecastMonths: z.literal([3, 6, 12]).nullable().default(null),
      budgets: z.boolean().default(false),
      transactions: z.boolean().default(false),
      goals: z.boolean().default(false),
    })
    .prefault({}),
});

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
