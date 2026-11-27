import { AppError } from "@/lib/errors";
import { toResponse } from "@/server/error-response";
import { withRequestLog } from "@/server/request-log";
import { isDatabaseReachable } from "@/server/services/health";
import { isStorageReachable } from "@/server/storage/s3";

export const dynamic = "force-dynamic";

export function GET(request: Request) {
  return withRequestLog(request, checkHealth);
}

async function checkHealth() {
  const [database, storage] = await Promise.all([isDatabaseReachable(), isStorageReachable()]);
  if (!database) {
    return toResponse(
      new AppError("SERVICE_UNAVAILABLE", 503, "Die Datenbank ist gerade nicht erreichbar."),
    );
  }
  if (!storage) {
    return toResponse(
      new AppError("SERVICE_UNAVAILABLE", 503, "Der Dateispeicher ist gerade nicht erreichbar."),
    );
  }
  return Response.json({ ok: true });
}
