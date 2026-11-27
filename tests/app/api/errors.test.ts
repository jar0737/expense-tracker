/**
 * Unexpected errors answer 500 in the API error format, without message, details or stack
 * (step 14, task 8). Runs with NODE_ENV=production, the way the app runs in operation.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as cleanupRoute } from "@/app/api/cron/cleanup/route";
import { POST as monthCloseRoute } from "@/app/api/cron/month-close/route";
import { POST as recurringRoute } from "@/app/api/cron/recurring/route";
import { INTERNAL_ERROR_MESSAGE } from "@/server/error-response";
import { auth } from "@/server/auth/auth";
import { toApiErrorResponse } from "@/server/auth/response";
import { prisma } from "@/server/db";
import { setMailTransport } from "@/server/mail/send";
import { BASE_URL, captureMails, createVerifiedSession, signIn } from "../../helpers/auth";
import { resetDb } from "../../helpers/db";
import { routeParams } from "../../helpers/fixtures";
import { discoverRoutes, fillPath, type Route } from "../../helpers/routes";

const INTERNAL_ERROR = { error: { code: "INTERNAL_ERROR", message: INTERNAL_ERROR_MESSAGE } };

/** A failure whose message and stack must never reach a client. */
function leakyError(): Error {
  const error = new Error("insert 98765 Cent for bea@example.com failed at /srv/app/db.ts:12");
  error.stack = `${error.message}\n    at insert (/srv/app/src/server/services/transactions.ts:42:7)`;
  return error;
}

async function expectInternalError(response: Response) {
  expect(response.status).toBe(500);
  const text = await response.text();
  expect(JSON.parse(text)).toEqual(INTERNAL_ERROR);
  for (const leak of ["98765", "bea@example.com", "/srv/app", ".ts:", "    at "]) {
    expect(text).not.toContain(leak);
  }
}

/** Routes that have no session check and are tested on their own below. */
const WITHOUT_SESSION = new Set([
  "/api/auth/[...all]",
  "/api/cron/cleanup",
  "/api/cron/month-close",
  "/api/cron/recurring",
  "/api/health",
  "/api/[...path]",
]);

describe("unexpected errors in production", async () => {
  const routes = await discoverRoutes();
  let cookie: string;

  beforeAll(async () => {
    await resetDb();
    captureMails();
    cookie = await createVerifiedSession("fehler@example.com");
  }, 30_000);

  beforeEach(() => {
    vi.stubEnv("NODE_ENV", "production");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    setMailTransport(undefined);
    await resetDb();
    await prisma.$disconnect();
  });

  const send = (route: Route, headers: Record<string, string> = {}) => {
    const params = { id: "unbekannt", month: "2026-10", all: "x", path: "x" };
    return route.handler(
      new Request(`${BASE_URL}${fillPath(route.path, params)}`, {
        method: route.method,
        headers: { origin: BASE_URL, cookie, ...headers },
      }),
      routeParams(params),
    );
  };

  it.each(
    routes
      .filter((route) => !WITHOUT_SESSION.has(route.path))
      .map((route) => [route.key, route] as const),
  )("%s answers a failing session lookup with the standard 500", async (_key, route) => {
    vi.spyOn(auth.api, "getSession").mockRejectedValue(leakyError());
    await expectInternalError(await send(route));
  });

  it("covers every route with a session check", () => {
    const sessionRoutes = routes.filter((route) => !WITHOUT_SESSION.has(route.path));
    expect(sessionRoutes.length).toBeGreaterThan(45);
    expect(
      routes.filter((route) => WITHOUT_SESSION.has(route.path)).map((route) => route.path),
    ).toEqual(expect.arrayContaining([...WITHOUT_SESSION]));
  });

  it.each([
    [
      "Prisma-like object",
      { name: "PrismaClientKnownRequestError", code: "P1001", message: "98765" },
    ],
    ["string", "98765 for bea@example.com"],
    ["undefined", undefined],
  ])("answers a thrown %s the same way", async (_name, thrown) => {
    vi.spyOn(auth.api, "getSession").mockRejectedValue(thrown);
    const route = routes.find((candidate) => candidate.key === "GET /api/transactions")!;
    await expectInternalError(await send(route));
  });

  it("answers a failing query behind a valid session with the standard 500", async () => {
    vi.spyOn(prisma.transaction, "findMany").mockRejectedValue(leakyError());
    const route = routes.find((candidate) => candidate.key === "GET /api/transactions")!;
    await expectInternalError(await send(route));
  });

  it.each([
    ["cleanup", cleanupRoute, () => vi.spyOn(prisma.pendingStorageDeletion, "findMany")],
    ["month-close", monthCloseRoute, () => vi.spyOn(prisma.user, "findMany")],
    ["recurring", recurringRoute, () => vi.spyOn(prisma.recurringRule, "findMany")],
  ] as const)("cron %s answers a failing job with the standard 500", async (name, route, spy) => {
    spy().mockRejectedValue(leakyError());
    const response = await route(
      new Request(`${BASE_URL}/api/cron/${name}`, {
        method: "POST",
        headers: { authorization: `Bearer ${process.env.CRON_SECRET}` },
      }),
    );
    await expectInternalError(response);
  });

  it("answers a failing sign-in with the standard 500", async () => {
    vi.spyOn(prisma.user, "findFirst").mockRejectedValue(leakyError());
    vi.spyOn(prisma.user, "findUnique").mockRejectedValue(leakyError());
    await expectInternalError(await signIn("fehler@example.com"));
  });

  it("replaces whatever Better Auth puts into a 5xx body", async () => {
    const response = await toApiErrorResponse(
      Response.json(
        { code: "FAILED_TO_CREATE_USER", message: "duplicate key bea@example.com", stack: "at x" },
        { status: 500, headers: { "set-cookie": "a=b", "x-request-id": "keep-12345678" } },
      ),
    );
    await expectInternalError(response.clone());
    expect(response.headers.get("content-type")).toBe("application/json");
    expect(response.headers.get("x-request-id")).toBe("keep-12345678");
  });

  it("answers unknown API paths with 404 in the API error format", async () => {
    const unknown = routes.filter((route) => route.path === "/api/[...path]");
    expect(unknown.map((route) => route.method).sort()).toEqual([
      "DELETE",
      "GET",
      "PATCH",
      "POST",
      "PUT",
    ]);
    for (const route of unknown) {
      const response = await send(route);
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({
        error: { code: "NOT_FOUND", message: "Diese Adresse gibt es nicht." },
      });
    }
  });

  it("answers unknown Better Auth paths with the same 404", async () => {
    const authRoute = routes.find((route) => route.key === "GET /api/auth/[...all]")!;
    const response = await authRoute.handler(
      new Request(`${BASE_URL}/api/auth/gibt-es-nicht`, { headers: { origin: BASE_URL } }),
      routeParams({ all: ["gibt-es-nicht"] }),
    );
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: { code: "NOT_FOUND", message: "Diese Adresse gibt es nicht." },
    });
  });
});
