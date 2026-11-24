import { describe, expect, it } from "vitest";
import { assertOwnOrigin } from "@/server/auth/origin";
import { authPostRequest, createVerifiedSession, captureMails } from "../../helpers/auth";
import { resetDb } from "../../helpers/db";
import { authed } from "@/server/auth/route";
import { routeParams } from "../../helpers/fixtures";

const URL = "http://localhost:3000/api/transactions";

function request(method: string, headers: Record<string, string> = {}) {
  return new Request(URL, { method, headers });
}

describe("assertOwnOrigin", () => {
  it.each(["GET", "HEAD", "OPTIONS"])("lets %s through without an origin", (method) => {
    expect(() => assertOwnOrigin(request(method))).not.toThrow();
  });

  it.each(["POST", "PUT", "PATCH", "DELETE"])("lets %s through from the own origin", (method) => {
    const own = request(method, { origin: "http://localhost:3000" });
    expect(() => assertOwnOrigin(own)).not.toThrow();
  });

  it.each([
    ["no origin", {}],
    ["another site", { origin: "https://evil.example" }],
    ["a null origin", { origin: "null" }],
    ["a look-alike host", { origin: "http://localhost:3000.evil.example" }],
    ["another port", { origin: "http://localhost:4000" }],
    ["another protocol", { origin: "https://localhost:3000" }],
    ["only a matching referer", { referer: "http://localhost:3000/buchungen" }],
  ])("refuses a change with %s", (_name, headers) => {
    expect(() => assertOwnOrigin(request("POST", headers as Record<string, string>))).toThrow(
      expect.objectContaining({ code: "FORBIDDEN_ORIGIN", status: 403 }),
    );
  });
});

describe("routes behind authed", () => {
  it("refuse a foreign origin before anything else happens", async () => {
    let called = false;
    const route = authed(async () => {
      called = true;
      return Response.json({});
    });
    const response = await route(
      request("POST", { origin: "https://evil.example" }),
      routeParams({}),
    );
    expect(response.status).toBe(403);
    expect((await response.json()).error.code).toBe("FORBIDDEN_ORIGIN");
    expect(called).toBe(false);
  });
});

describe("Better Auth", () => {
  it("refuses a foreign origin for a signed-in user", async () => {
    await resetDb();
    captureMails();
    const cookie = await createVerifiedSession("anna@example.com");
    const response = await authPostRequest(
      "/sign-out",
      {},
      { cookie, origin: "https://evil.example" },
    );
    expect(response.status).toBe(403);
    expect((await authPostRequest("/sign-out", {}, { cookie })).status).toBe(200);
    await resetDb();
  });
});
