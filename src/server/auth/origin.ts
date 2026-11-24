import { env } from "@/lib/env";
import { AppError } from "@/lib/errors";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const OWN_ORIGIN = new URL(env.BETTER_AUTH_URL).origin;

/**
 * Changes may only come from the app itself (CSRF). Browsers send Origin with every request that
 * is not a GET, so a missing one is refused as well.
 */
export function assertOwnOrigin(request: Request): void {
  if (SAFE_METHODS.has(request.method)) return;
  if (request.headers.get("origin") === OWN_ORIGIN) return;
  throw new AppError("FORBIDDEN_ORIGIN", 403, "Diese Anfrage kommt nicht von der App.");
}
