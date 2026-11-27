import { createHash, timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { toResponse } from "@/server/error-response";
import { withRequestLog } from "@/server/request-log";

function digest(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

/** Wraps a cron endpoint: it only runs with the bearer token from CRON_SECRET. */
export function cronRoute(handler: () => Promise<Response>) {
  return (request: Request): Promise<Response> =>
    withRequestLog(request, async () => {
      try {
        const token = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
        // Comparing digests keeps the length of the secret out of the timing.
        if (!timingSafeEqual(digest(token), digest(env.CRON_SECRET))) {
          throw new AppError("UNAUTHENTICATED", 401, "Nicht berechtigt.");
        }
        return await handler();
      } catch (error) {
        return toResponse(error);
      }
    });
}
