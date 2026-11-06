import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { AppError, toResponse } from "@/lib/errors";

describe("toResponse", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("maps an AppError to its status and the API format", async () => {
    const response = toResponse(
      new AppError("NOT_FOUND", 404, "Buchung nicht gefunden.", { id: "x" }),
    );
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: { code: "NOT_FOUND", message: "Buchung nicht gefunden.", details: { id: "x" } },
    });
  });

  it("maps a ZodError to VALIDATION_ERROR with field details", async () => {
    const { error } = z.object({ name: z.string() }).safeParse({});
    const response = toResponse(error);
    const body = await response.json();
    expect(response.status).toBe(400);
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(body.error.details[0].path).toBe("name");
  });

  it("hides unknown errors from the client and from the log", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = toResponse(new Error("amount 1234 of user@example.com"));

    expect(response.status).toBe(500);
    const text = await response.text();
    expect(text).toContain("INTERNAL_ERROR");
    expect(text).not.toContain("user@example.com");
    expect(JSON.stringify(log.mock.calls)).not.toContain("user@example.com");
  });
});
