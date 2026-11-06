import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET as categoryChange } from "@/app/api/analytics/category-change/route";
import { GET as daily } from "@/app/api/analytics/daily/route";
import { GET as months } from "@/app/api/analytics/months/route";
import { GET as weekdays } from "@/app/api/analytics/weekdays/route";
import { GET as dashboard } from "@/app/api/dashboard/route";
import { prisma } from "@/server/db";
import { setMailTransport } from "@/server/mail/send";
import { captureMails, createVerifiedSession } from "../../helpers/auth";
import { resetDb } from "../../helpers/db";
import { addExpense, apiRequest, categoryIdOf, routeParams } from "../../helpers/fixtures";

const NO_PARAMS = routeParams({});
const MARKER_CENTS = 7654321;

const ENDPOINTS = [
  ["/api/dashboard?month=2026-10", dashboard],
  ["/api/analytics/months?count=6", months],
  ["/api/analytics/daily?month=2026-10", daily],
  ["/api/analytics/weekdays?month=2026-10", weekdays],
  ["/api/analytics/category-change?month=2026-10", categoryChange],
] as const;

describe("dashboard and analytics endpoints", () => {
  let cookieA: string;
  let cookieB: string;

  beforeAll(async () => {
    await resetDb();
    captureMails();
    cookieA = await createVerifiedSession("a@example.com");
    cookieB = await createVerifiedSession("b@example.com");
    const userA = await prisma.user.findUniqueOrThrow({ where: { email: "a@example.com" } });
    await addExpense(userA.id, await categoryIdOf(userA.id, "Freizeit"), MARKER_CENTS);
  }, 30_000);

  afterAll(async () => {
    setMailTransport(undefined);
    await resetDb();
    await prisma.$disconnect();
  });

  it.each(ENDPOINTS)("%s answers 401 without a session", async (path, route) => {
    expect((await route(apiRequest(path), NO_PARAMS)).status).toBe(401);
  });

  it.each(ENDPOINTS)("%s shows user B nothing of user A", async (path, route) => {
    const response = await route(apiRequest(path, { cookie: cookieB }), NO_PARAMS);
    expect(response.status).toBe(200);
    const text = await response.text();
    expect(text).not.toContain(String(MARKER_CENTS));
    expect(text).not.toContain("Testbuchung");
  });

  it.each(ENDPOINTS)("%s shows user A their own data", async (path, route) => {
    const response = await route(apiRequest(path, { cookie: cookieA }), NO_PARAMS);
    expect(response.status).toBe(200);
    if (!path.includes("months")) {
      expect(await response.text()).toContain(
        path.includes("weekdays") || path.includes("daily") || path.includes("change")
          ? String(MARKER_CENTS)
          : "Testbuchung",
      );
    }
  });

  it.each([
    ["/api/dashboard?month=2026-13", dashboard],
    ["/api/analytics/months?count=0", months],
    ["/api/analytics/months?count=25", months],
    ["/api/analytics/daily", daily],
    ["/api/analytics/weekdays?month=abc", weekdays],
    ["/api/analytics/category-change?month=2026-1", categoryChange],
  ] as const)("%s answers 400", async (path, route) => {
    const response = await route(apiRequest(path, { cookie: cookieA }), NO_PARAMS);
    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe("VALIDATION_ERROR");
  });

  it("uses the current month when none is given", async () => {
    const response = await dashboard(apiRequest("/api/dashboard", { cookie: cookieB }), NO_PARAMS);
    expect(response.status).toBe(200);
    expect((await response.json()).isCurrent).toBe(true);
  });
});
