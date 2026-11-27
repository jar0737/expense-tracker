import { randomUUID } from "node:crypto";
import { toResponse } from "@/server/error-response";
import { logger, requestContext } from "./log";

export const REQUEST_ID_HEADER = "x-request-id";

/** An ID from the proxy in front is kept, so its log and ours can be joined. Anything else is replaced. */
const VALID_REQUEST_ID = /^[A-Za-z0-9_-]{8,64}$/;

function requestIdOf(request: Request): string {
  const incoming = request.headers.get(REQUEST_ID_HEADER);
  return incoming && VALID_REQUEST_ID.test(incoming) ? incoming : randomUUID();
}

function withHeader(response: Response, name: string, value: string): Response {
  try {
    response.headers.set(name, value);
    return response;
  } catch {
    // Some responses have immutable headers.
    const headers = new Headers(response.headers);
    headers.set(name, value);
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }
}

/**
 * Runs an API handler with a request ID and writes one line per request: method, path
 * without the query (it can hold search terms), status and duration. Never bodies.
 */
export function withRequestLog(
  request: Request,
  handler: () => Promise<Response>,
): Promise<Response> {
  const requestId = requestIdOf(request);
  const started = performance.now();
  return requestContext.run({ requestId }, async () => {
    let response: Response;
    try {
      response = await handler();
    } catch (error) {
      response = toResponse(error);
    }
    const entry = {
      method: request.method,
      path: new URL(request.url).pathname,
      status: response.status,
      durationMs: Math.round(performance.now() - started),
    };
    if (response.status >= 500) logger.error(entry, "request failed");
    else logger.info(entry, "request");
    return withHeader(response, REQUEST_ID_HEADER, requestId);
  });
}
