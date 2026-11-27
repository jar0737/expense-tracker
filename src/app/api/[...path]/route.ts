import { AppError } from "@/lib/errors";
import { toResponse } from "@/server/error-response";
import { withRequestLog } from "@/server/request-log";

/** Unknown API paths answer in the API error format instead of with Next.js's HTML page. */
function notFound(request: Request): Promise<Response> {
  return withRequestLog(request, async () =>
    toResponse(new AppError("NOT_FOUND", 404, "Diese Adresse gibt es nicht.")),
  );
}

export {
  notFound as GET,
  notFound as POST,
  notFound as PUT,
  notFound as PATCH,
  notFound as DELETE,
};
