import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { GET as listTransactions, POST as createTransaction } from "@/app/api/transactions/route";
import { PATCH as updateTransaction } from "@/app/api/transactions/[id]/route";
import { AppError } from "@/lib/errors";
import { auth } from "@/server/auth/auth";
import { prisma } from "@/server/db";
import { errorInfo, scrub, scrubText } from "@/server/log";
import { setMailTransport } from "@/server/mail/send";
import { withRequestLog } from "@/server/request-log";
import { BASE_URL, captureMails, createVerifiedSession } from "../helpers/auth";
import { resetDb } from "../helpers/db";
import { apiRequest, categoryIdOf, routeParams } from "../helpers/fixtures";
import { captureLogs, type CapturedLogs } from "../helpers/logs";
import { discoverRoutes, fillPath } from "../helpers/routes";

const NO_PARAMS = routeParams({});
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

describe("redaction", () => {
  it("removes sensitive fields at any depth", () => {
    expect(
      scrub({
        amountCents: 1234,
        budget: { limitCents: 5000, items: [{ description: "REWE", note: "privat" }] },
        user: { email: "a@example.com", password: "x", firstName: "Bea" },
        headers: { authorization: "Bearer t", cookie: "s=1" },
        resetToken: "abc",
        status: 200,
      }),
    ).toEqual({
      amountCents: "[redacted]",
      budget: {
        limitCents: "[redacted]",
        items: [{ description: "[redacted]", note: "[redacted]" }],
      },
      user: { email: "[redacted]", password: "[redacted]", firstName: "[redacted]" },
      headers: { authorization: "[redacted]", cookie: "[redacted]" },
      resetToken: "[redacted]",
      status: 200,
    });
  });

  it("removes addresses and links from free text", () => {
    expect(
      scrubText("Mail an bea@example.com, Link https://app.local/reset?token=abc123 gesendet"),
    ).toBe("Mail an [redacted], Link [redacted] gesendet");
  });

  it("keeps name, code and stack frames of an error, never its message", () => {
    const error = Object.assign(new Error("amount 1234 for bea@example.com"), { code: "P2002" });
    const info = errorInfo(error);
    expect(info).toMatchObject({ name: "Error", code: "P2002" });
    expect(info.stack).toEqual(expect.arrayContaining([expect.stringMatching(/^at /)]));
    expect(JSON.stringify(info)).not.toContain("1234");
    expect(JSON.stringify(info)).not.toContain("bea@example.com");
  });

  it("names thrown values that are no Error instance", () => {
    class DriverError {
      message = "duplicate 1234";
    }
    expect(errorInfo(new DriverError())).toEqual({ name: "DriverError" });
    expect(errorInfo({ name: "PrismaClientKnownRequestError", code: "P2025" })).toEqual({
      name: "PrismaClientKnownRequestError",
      code: "P2025",
    });
    expect(errorInfo("oops")).toEqual({ name: "string" });
  });

  it("drops codes that look like text", () => {
    const error = Object.assign(new Error("x"), { code: "Kein Zugriff für bea@example.com" });
    expect(errorInfo(error)).not.toHaveProperty("code");
  });
});

describe("request log", () => {
  let cookie: string;
  let categoryId: string;
  let logs: CapturedLogs;

  beforeAll(async () => {
    await resetDb();
    captureMails();
    cookie = await createVerifiedSession("log@example.com");
    const user = await prisma.user.findUniqueOrThrow({ where: { email: "log@example.com" } });
    categoryId = await categoryIdOf(user.id, "Freizeit");
  }, 30_000);

  afterEach(() => logs?.restore());

  afterAll(async () => {
    setMailTransport(undefined);
    await resetDb();
    await prisma.$disconnect();
  });

  it("logs a booking without amount, description or note", async () => {
    logs = captureLogs();
    const created = await createTransaction(
      apiRequest("/api/transactions", {
        method: "POST",
        cookie,
        body: {
          type: "EXPENSE",
          amountCents: 98765,
          date: "2026-10-12",
          description: "Geheimer Einkauf",
          note: "Notiz nur für mich",
          categoryId,
        },
      }),
      NO_PARAMS,
    );
    expect(created.status).toBe(201);
    const { id } = (await created.json()).transaction;
    const updated = await updateTransaction(
      apiRequest(`/api/transactions/${id}`, {
        method: "PATCH",
        cookie,
        body: { amountCents: 87654, description: "Noch geheimer" },
      }),
      routeParams({ id }),
    );
    expect(updated.status).toBe(200);
    const searched = await listTransactions(
      apiRequest("/api/transactions?q=Geheimer%20Einkauf", { cookie }),
      NO_PARAMS,
    );
    expect(searched.status).toBe(200);
    logs.restore();

    expect(logs.lines).toEqual([
      expect.objectContaining({
        level: "info",
        msg: "request",
        method: "POST",
        path: "/api/transactions",
        status: 201,
        requestId: created.headers.get("x-request-id"),
        durationMs: expect.any(Number),
        time: expect.any(String),
      }),
      expect.objectContaining({
        method: "PATCH",
        path: `/api/transactions/${id}`,
        requestId: updated.headers.get("x-request-id"),
      }),
      expect.objectContaining({ method: "GET", path: "/api/transactions" }),
    ]);
    const text = logs.text();
    for (const secret of ["98765", "87654", "Geheimer", "geheimer", "Notiz", "log@example.com"]) {
      expect(text).not.toContain(secret);
    }
  });

  it("gives every request its own ID", async () => {
    const first = await listTransactions(apiRequest("/api/transactions", { cookie }), NO_PARAMS);
    const second = await listTransactions(apiRequest("/api/transactions", { cookie }), NO_PARAMS);
    expect(first.headers.get("x-request-id")).toMatch(UUID);
    expect(second.headers.get("x-request-id")).toMatch(UUID);
    expect(first.headers.get("x-request-id")).not.toBe(second.headers.get("x-request-id"));
  });

  it("keeps a valid ID from the proxy and replaces anything else", async () => {
    const withId = (id: string) =>
      new Request(`${BASE_URL}/api/transactions`, {
        headers: { origin: BASE_URL, cookie, "x-request-id": id },
      });
    const kept = await listTransactions(withId("proxy-1234abcd"), NO_PARAMS);
    expect(kept.headers.get("x-request-id")).toBe("proxy-1234abcd");
    for (const bad of ["kurz", "mit leerzeichen und so", "x".repeat(65), "a@example.com-123"]) {
      const replaced = await listTransactions(withId(bad), NO_PARAMS);
      expect(replaced.headers.get("x-request-id")).toMatch(UUID);
    }
  });

  it("ties an unexpected error to its request, without the message", async () => {
    logs = captureLogs();
    const response = await withRequestLog(new Request(`${BASE_URL}/api/probe`), async () => {
      throw new Error("98765 Cent für log@example.com");
    });
    logs.restore();

    expect(response.status).toBe(500);
    const requestId = response.headers.get("x-request-id");
    expect(logs.lines).toEqual([
      expect.objectContaining({
        level: "error",
        msg: "unexpected error",
        requestId,
        err: {
          name: "Error",
          stack: expect.arrayContaining([expect.stringMatching(/^at .*log\.test\.ts/)]),
        },
      }),
      expect.objectContaining({ level: "error", msg: "request failed", status: 500, requestId }),
    ]);
    expect(logs.text()).not.toContain("98765");
    expect(logs.text()).not.toContain("log@example.com");
  });

  it("logs expected errors only as the request line", async () => {
    logs = captureLogs();
    const response = await withRequestLog(new Request(`${BASE_URL}/api/probe`), async () => {
      throw new AppError("NOT_FOUND", 404, "Buchung nicht gefunden.");
    });
    logs.restore();
    expect(response.status).toBe(404);
    expect(logs.lines).toEqual([expect.objectContaining({ msg: "request", status: 404 })]);
  });

  it("routes Better Auth's output through the logger, redacted", async () => {
    logs = captureLogs();
    const { logger } = await auth.$context;
    logger.error(
      "Could not send mail to bea@example.com",
      new Error("SMTP refused bea@example.com"),
      { email: "bea@example.com", token: "geheimes-token" },
    );
    logs.restore();

    expect(logs.lines).toEqual([
      expect.objectContaining({
        level: "error",
        source: "better-auth",
        msg: "Could not send mail to [redacted]",
      }),
    ]);
    expect(logs.text()).not.toContain("bea@example.com");
    expect(logs.text()).not.toContain("geheimes-token");
  });
});

describe("every API route", async () => {
  const routes = await discoverRoutes();

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it.each(routes.map((route) => [route.key, route] as const))(
    "%s answers with a request ID",
    async (_key, route) => {
      const params = { id: "unbekannt", month: "2026-10", all: "unbekannt", path: "unbekannt" };
      const request = new Request(`${BASE_URL}${fillPath(route.path, params)}`, {
        method: route.method,
        headers: { origin: BASE_URL },
      });
      const response = await route.handler(request, routeParams(params));
      expect(response.headers.get("x-request-id")).toMatch(UUID);
    },
  );
});
