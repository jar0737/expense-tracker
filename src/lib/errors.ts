import { ZodError } from "zod";
import { logger } from "@/server/log";

export class AppError extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "AppError";
  }
}

function retryAfter(details: unknown): HeadersInit | undefined {
  if (typeof details !== "object" || details === null) return undefined;
  if (!("retryAfterSeconds" in details)) return undefined;
  return { "retry-after": String(details.retryAfterSeconds) };
}

function errorResponse(status: number, code: string, message: string, details?: unknown) {
  const headers = retryAfter(details);
  return Response.json({ error: { code, message, details } }, { status, headers });
}

export const INTERNAL_ERROR_MESSAGE =
  "Etwas ist schiefgelaufen. Bitte versuche es später noch einmal.";

/** The answer to every unexpected error: no message, details or stack, in any environment. */
export function internalErrorResponse(headers?: HeadersInit): Response {
  return Response.json(
    { error: { code: "INTERNAL_ERROR", message: INTERNAL_ERROR_MESSAGE } },
    { status: 500, headers },
  );
}

/** Turns any thrown value into the API error format. Unknown errors reveal nothing to the client. */
export function toResponse(error: unknown): Response {
  if (error instanceof AppError) {
    return errorResponse(error.status, error.code, error.message, error.details);
  }
  if (error instanceof ZodError) {
    const details = error.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message,
    }));
    return errorResponse(400, "VALIDATION_ERROR", "Die Eingabe ist ungültig.", details);
  }
  // The logger keeps the name, code and stack frames, never the message: it can contain user data.
  logger.error({ err: error }, "unexpected error");
  return internalErrorResponse();
}
