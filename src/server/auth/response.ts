import { internalErrorResponse } from "@/server/error-response";
import { WEAK_PASSWORD_MESSAGE } from "@/lib/validation";

const FALLBACK_MESSAGE = "Das hat nicht geklappt. Bitte versuche es noch einmal.";

const GERMAN_MESSAGES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "E-Mail-Adresse oder Passwort stimmt nicht.",
  EMAIL_NOT_VERIFIED: "Bitte bestätige zuerst deine E-Mail-Adresse.",
  INVALID_TOKEN: "Der Link ist ungültig oder abgelaufen. Bitte fordere einen neuen an.",
  TOKEN_EXPIRED: "Der Link ist ungültig oder abgelaufen. Bitte fordere einen neuen an.",
  INVALID_EMAIL: "Bitte gib eine gültige E-Mail-Adresse ein.",
  INVALID_PASSWORD: "Das aktuelle Passwort stimmt nicht.",
  PASSWORD_TOO_SHORT: WEAK_PASSWORD_MESSAGE,
  PASSWORD_TOO_LONG: "Das Passwort ist zu lang.",
  WEAK_PASSWORD: WEAK_PASSWORD_MESSAGE,
  TOO_MANY_REQUESTS: "Zu viele Versuche. Bitte warte 15 Minuten und versuche es dann noch einmal.",
  NOT_FOUND: "Diese Adresse gibt es nicht.",
};

/** Brings Better Auth's error responses into the app's error format, with German messages. */
export async function toApiErrorResponse(response: Response): Promise<Response> {
  if (response.status < 400) return response;
  if (response.status >= 500) {
    // Better Auth has logged the cause through our logger; its body may name it.
    const headers = new Headers(response.headers);
    headers.delete("content-length");
    headers.delete("content-type");
    return internalErrorResponse(headers);
  }

  const body: unknown = await response
    .clone()
    .json()
    .catch(() => null);
  const code =
    typeof body === "object" && body !== null && "code" in body && typeof body.code === "string"
      ? body.code
      : response.status === 429
        ? "TOO_MANY_REQUESTS"
        : response.status === 404
          ? "NOT_FOUND"
          : "AUTH_ERROR";

  const headers = new Headers(response.headers);
  headers.delete("content-length");
  headers.set("content-type", "application/json");
  return new Response(
    JSON.stringify({ error: { code, message: GERMAN_MESSAGES[code] ?? FALLBACK_MESSAGE } }),
    { status: response.status, headers },
  );
}
