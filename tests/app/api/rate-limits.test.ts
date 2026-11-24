import { readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { POST as uploadRoute } from "@/app/api/receipts/route";
import { POST as bulkRoute } from "@/app/api/transactions/bulk/route";
import { prisma } from "@/server/db";
import { setMailTransport } from "@/server/mail/send";
import { IP_LIMIT, LIMITS } from "@/server/rate-limits";
import { consumeRateLimit, rateLimitKey } from "@/server/services/rate-limit";
import { authPostRequest, BASE_URL, captureMails, createVerifiedSession } from "../../helpers/auth";
import { resetDb } from "../../helpers/db";
import { categoryIdOf, routeParams } from "../../helpers/fixtures";

const NO_PARAMS = routeParams({});
const FILE = readFileSync(path.join(__dirname, "../../fixtures/sample.pdf"));

describe("rate limits", () => {
  let cookieA: string;
  let cookieB: string;
  let userA: string;
  let categoryA: string;

  beforeAll(async () => {
    await resetDb();
    captureMails();
    cookieA = await createVerifiedSession("a@example.com");
    cookieB = await createVerifiedSession("b@example.com");
    userA = (await prisma.user.findUniqueOrThrow({ where: { email: "a@example.com" } })).id;
    categoryA = await categoryIdOf(userA, "Freizeit");
  }, 30_000);

  beforeEach(async () => {
    await prisma.rateLimit.deleteMany();
  });

  afterAll(async () => {
    setMailTransport(undefined);
    await resetDb();
    await prisma.$disconnect();
  });

  const headers = (cookie: string, ip?: string) => ({
    origin: BASE_URL,
    cookie,
    ...(ip ? { "x-forwarded-for": ip } : {}),
  });
  const upload = (cookie: string, ip?: string) => {
    const body = new FormData();
    body.set("file", new File([FILE], "beleg.pdf"));
    return uploadRoute(
      new Request(`${BASE_URL}/api/receipts`, {
        method: "POST",
        headers: headers(cookie, ip),
        body,
      }),
      NO_PARAMS,
    );
  };
  const bulk = (cookie: string, items: unknown, ip?: string) =>
    bulkRoute(
      new Request(`${BASE_URL}/api/transactions/bulk`, {
        method: "POST",
        headers: headers(cookie, ip),
        body: JSON.stringify({ items }),
      }),
      NO_PARAMS,
    );
  const item = () => ({
    type: "EXPENSE",
    amountCents: 100,
    date: "2026-10-12",
    description: "Testbuchung",
    categoryId: categoryA,
  });
  /** Uses up a limit without the cost of the real requests. */
  const useUp = async (key: string, limit: { limit: number; windowMs: number }) => {
    for (let i = 0; i < limit.limit; i++) await consumeRateLimit(key, limit);
  };

  it("limits uploads per user and says when to try again", async () => {
    await useUp(rateLimitKey("upload", userA), LIMITS.upload);
    const blocked = await upload(cookieA);
    expect(blocked.status).toBe(429);
    expect((await blocked.json()).error.code).toBe("TOO_MANY_REQUESTS");
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(3500);
    expect((await upload(cookieB)).status).toBe(201);
  });

  it("limits bulk entries per user", async () => {
    await useUp(rateLimitKey("bulk", userA), LIMITS.bulk);
    expect((await bulk(cookieA, [item()])).status).toBe(429);
  });

  it("does not count bulk entries that are invalid", async () => {
    for (let i = 0; i <= LIMITS.bulk.limit; i++) await bulk(cookieA, [{}]);
    expect((await bulk(cookieA, [item()])).status).toBe(201);
  });

  it("limits an address over all users and actions", async () => {
    const ip = "198.51.100.7";
    await useUp(rateLimitKey("ip", ip), IP_LIMIT);
    expect((await upload(cookieA, ip)).status).toBe(429);
    expect((await bulk(cookieB, [item()], ip)).status).toBe(429);
    expect((await upload(cookieA, "198.51.100.8")).status).toBe(201);
  });

  it("counts an action for the address as well", async () => {
    const ip = "198.51.100.9";
    await upload(cookieA, ip);
    const entry = await prisma.rateLimit.findUnique({ where: { key: rateLimitKey("ip", ip) } });
    expect(entry!.count).toBe(1);
  });

  it("trusts only the address its own proxy added", async () => {
    const ip = "198.51.100.10";
    await useUp(rateLimitKey("ip", ip), IP_LIMIT);
    expect((await upload(cookieA, `1.2.3.4, ${ip}`)).status).toBe(429);
  });

  it("does not lock everybody out when the address is unknown", async () => {
    await useUp(rateLimitKey("ip", "unknown"), IP_LIMIT);
    expect((await upload(cookieA)).status).toBe(201);
  });

  it("limits sign-in attempts of an address over all accounts", async () => {
    const ip = "198.51.100.11";
    const attempt = (n: number, from = ip) =>
      authPostRequest(
        "/sign-in/email",
        { email: `nobody${n}@example.com`, password: "Falsches-Passwort-1" },
        { ip: from },
      );
    expect((await attempt(0)).status).toBe(401);
    await useUp(rateLimitKey("ip-auth", ip), { limit: 50, windowMs: 15 * 60_000 });
    expect((await attempt(1)).status).toBe(429);
    expect((await attempt(2, "198.51.100.12")).status).toBe(401);
  });
});
