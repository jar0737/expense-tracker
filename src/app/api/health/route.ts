import { AppError, toResponse } from "@/lib/errors";
import { isDatabaseReachable } from "@/server/services/health";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!(await isDatabaseReachable())) {
    return toResponse(
      new AppError("SERVICE_UNAVAILABLE", 503, "Die Datenbank ist gerade nicht erreichbar."),
    );
  }
  return Response.json({ ok: true });
}
