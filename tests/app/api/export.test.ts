import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as exportRoute } from "@/app/api/export/route";
import { monthOf } from "@/lib/dates";
import { prisma } from "@/server/db";
import { setMailTransport } from "@/server/mail/send";
import { captureMails, createVerifiedSession } from "../../helpers/auth";
import { resetDb } from "../../helpers/db";
import { apiRequest, routeParams } from "../../helpers/fixtures";
import { captureLogs } from "../../helpers/logs";

describe("POST /api/export", () => {
  let cookie: string;
  let otherCookie: string;

  beforeAll(async () => {
    await resetDb();
    captureMails();
    cookie = await createVerifiedSession("a@example.com");
    otherCookie = await createVerifiedSession("b@example.com");
  }, 30_000);

  beforeEach(async () => {
    await prisma.rateLimit.deleteMany();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    setMailTransport(undefined);
    await resetDb();
    await prisma.$disconnect();
  });

  const request = (body: unknown, as = cookie) =>
    exportRoute(apiRequest("/api/export", { method: "POST", cookie: as, body }), routeParams({}));

  it("answers 401 without a session", async () => {
    expect((await request({ format: "csv" }, "")).status).toBe(401);
  });

  it.each([
    ["csv", "text/csv; charset=utf-8"],
    ["pdf", "application/pdf"],
  ])("sends a %s file as a download that is never cached", async (format, contentType) => {
    const response = await request({ format });
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe(contentType);
    expect(response.headers.get("content-disposition")).toBe(
      `attachment; filename="finanzuebersicht-${monthOf(new Date())}.${format}"`,
    );
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect((await response.arrayBuffer()).byteLength).toBeGreaterThan(0);
  });

  it.each([
    ["no format", {}],
    ["an unknown format", { format: "xlsx" }],
    ["an unknown horizon", { format: "csv", include: { forecastMonths: 5 } }],
    ["an unknown part", { format: "csv", include: { receipts: true } }],
  ])("rejects %s", async (_name, body) => {
    expect((await request(body)).status).toBe(400);
  });

  it("accepts every part of the API", async () => {
    const include = { forecastMonths: 3, budgets: true, transactions: true, goals: true };
    expect((await request({ format: "csv", include })).status).toBe(200);
  });

  it("stops after 10 exports per hour, for this user only", async () => {
    for (let i = 0; i < 10; i++) expect((await request({ format: "csv" })).status).toBe(200);
    const blocked = await request({ format: "csv" });
    expect(blocked.status).toBe(429);
    expect((await blocked.json()).error.code).toBe("TOO_MANY_REQUESTS");
    expect((await request({ format: "csv" }, otherCookie)).status).toBe(200);
  });

  it("does not count invalid requests", async () => {
    for (let i = 0; i < 12; i++) await request({ format: "xlsx" });
    expect((await request({ format: "csv" })).status).toBe(200);
  });

  it("logs only the request line, without content", async () => {
    const console = (["log", "info", "warn", "error"] as const).map((level) =>
      vi.spyOn(globalThis.console, level).mockImplementation(() => {}),
    );
    const logs = captureLogs();
    await request({ format: "csv", include: { transactions: true } });
    logs.restore();

    for (const log of console) expect(log).not.toHaveBeenCalled();
    expect(logs.lines).toEqual([
      expect.objectContaining({ msg: "request", path: "/api/export", status: 200 }),
    ]);
  });
});
