import { describe, expect, it } from "vitest";
import { authCode, authMessage } from "@/lib/auth-client";

describe("authMessage", () => {
  it("reads the API format our server answers with", () => {
    const error = { status: 401, error: { code: "INVALID_EMAIL_OR_PASSWORD", message: "x" } };
    expect(authCode(error)).toBe("INVALID_EMAIL_OR_PASSWORD");
    expect(authMessage(error)).toBe("E-Mail-Adresse oder Passwort stimmt nicht.");
  });

  it("reads Better Auth's own format too", () => {
    expect(authMessage({ status: 403, code: "EMAIL_NOT_VERIFIED" })).toBe(
      "Bitte bestätige zuerst deine E-Mail-Adresse.",
    );
  });

  it("keeps a German message of the server for codes it does not know", () => {
    expect(
      authMessage({ status: 400, error: { code: "WEAK_PASSWORD", message: "Zu schwach." } }),
    ).toBe("Zu schwach.");
  });

  it("names the wait for too many attempts", () => {
    expect(authMessage({ status: 429 })).toContain("15 Minuten");
  });
});
