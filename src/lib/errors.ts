import { ZodError } from "zod";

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
  // Only the name: messages from database errors can contain user data.
  console.error("Unexpected error:", error instanceof Error ? error.name : typeof error);
  return errorResponse(
    500,
    "INTERNAL_ERROR",
    "Etwas ist schiefgelaufen. Bitte versuche es später noch einmal.",
  );
}
