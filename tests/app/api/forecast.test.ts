import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { GET as forecastRoute } from "@/app/api/forecast/route";
import { GET as recommendationsRoute } from "@/app/api/recommendations/route";
import { POST as applyRoute } from "@/app/api/recommendations/apply/route";
import { POST as dismissRoute } from "@/app/api/recommendations/dismiss/route";
import { addMonths, monthOf } from "@/lib/dates";
import { prisma } from "@/server/db";
import { setMailTransport } from "@/server/mail/send";
import { captureMails, createVerifiedSession } from "../../helpers/auth";
import { resetDb } from "../../helpers/db";
import {
  addBudget,
  addExpense,
  addGoal,
  apiRequest,
  categoryIdOf,
  routeParams,
} from "../../helpers/fixtures";

const NO_PARAMS = routeParams({});

describe("forecast and recommendation endpoints", () => {
  let cookieA: string;
  let cookieB: string;
  let userA: string;
  let categoryA: string;
  const thisMonth = monthOf(new Date());

  beforeAll(async () => {
    await resetDb();
    captureMails();
    cookieA = await createVerifiedSession("a@example.com");
    cookieB = await createVerifiedSession("b@example.com");
    userA = (await prisma.user.findUniqueOrThrow({ where: { email: "a@example.com" } })).id;
    categoryA = await categoryIdOf(userA, "Freizeit");
    await addBudget(categoryA, 10000, addMonths(thisMonth, -6));
    for (const back of [-1, -2, -3]) {
      await addExpense(userA, categoryA, 20000, `${addMonths(thisMonth, back)}-05`);
    }
    await addGoal(userA, "Ziel von A");
  }, 30_000);

  beforeEach(async () => {
    await prisma.recommendationDismissal.deleteMany();
    await prisma.categoryBudget.deleteMany({ where: { effectiveFrom: { gt: thisMonth } } });
  });

  afterAll(async () => {
    setMailTransport(undefined);
    await resetDb();
    await prisma.$disconnect();
  });

  const forecast = (query = "", cookie = cookieA) =>
    forecastRoute(apiRequest(`/api/forecast${query}`, { cookie }), NO_PARAMS);
  const recommendations = (cookie = cookieA) =>
    recommendationsRoute(apiRequest("/api/recommendations", { cookie }), NO_PARAMS);
  const apply = (body: unknown, cookie = cookieA) =>
    applyRoute(
      apiRequest("/api/recommendations/apply", { method: "POST", cookie, body }),
      NO_PARAMS,
    );
  const dismiss = (body: unknown, cookie = cookieA) =>
    dismissRoute(
      apiRequest("/api/recommendations/dismiss", { method: "POST", cookie, body }),
      NO_PARAMS,
    );

  it.each([
    ["GET /forecast", () => forecast("", "")],
    ["GET /recommendations", () => recommendations("")],
    ["POST /recommendations/apply", () => apply({}, "")],
    ["POST /recommendations/dismiss", () => dismiss({}, "")],
  ])("%s answers 401 without a session", async (_name, call) => {
    expect((await call()).status).toBe(401);
  });

  it.each([
    ["", 12],
    ["?months=3", 3],
    ["?months=6", 6],
    ["?months=12", 12],
  ])("forecast%s has %i months and the disclaimer", async (query, count) => {
    const body = await (await forecast(query)).json();
    expect(body.months).toHaveLength(count);
    expect(body.disclaimer).toContain("keine Finanzberatung");
  });

  it.each(["?months=0", "?months=4", "?months=24", "?months=abc", "?months=12.5"])(
    "forecast%s answers 400",
    async (query) => {
      expect((await forecast(query)).status).toBe(400);
    },
  );

  it("shows a user only their own forecast and recommendations", async () => {
    expect((await (await recommendations()).json()).items).toHaveLength(1);

    const ofB = await (await forecast("", cookieB)).json();
    expect(ofB.goals).toEqual([]);
    expect(ofB.basedOnMonths).toBe(0);
    expect(ofB.categories.every((entry: { expectedCents: number }) => !entry.expectedCents)).toBe(
      true,
    );
    expect((await (await recommendations(cookieB)).json()).items).toEqual([]);
  });

  it("applies budgets from next month on", async () => {
    const response = await apply({ items: [{ categoryId: categoryA, amountCents: 20000 }] });
    expect(response.status).toBe(200);
    expect((await response.json()).month).toBe(addMonths(thisMonth, 1));
  });

  it.each([
    ["no items", { items: [] }],
    ["a negative budget", { items: [{ categoryId: "x", amountCents: -1 }] }],
    [
      "a category twice",
      {
        items: [
          { categoryId: "x", amountCents: 1 },
          { categoryId: "x", amountCents: 2 },
        ],
      },
    ],
  ])("apply rejects %s", async (_name, body) => {
    expect((await apply(body)).status).toBe(400);
  });

  it("does not let a user change or dismiss categories of another", async () => {
    const items = [{ categoryId: categoryA, amountCents: 1 }];
    expect((await apply({ items }, cookieB)).status).toBe(404);
    expect((await dismiss({ categoryId: categoryA }, cookieB)).status).toBe(404);
    expect(await prisma.recommendationDismissal.count()).toBe(0);
    expect(await prisma.categoryBudget.count({ where: { amountCents: 1 } })).toBe(0);
  });

  it("dismisses for three months", async () => {
    const response = await dismiss({ categoryId: categoryA });
    expect(await response.json()).toEqual({
      categoryId: categoryA,
      until: addMonths(thisMonth, 3),
    });
    expect((await (await recommendations()).json()).items).toEqual([]);
  });

  it("answers 404 for a category that does not exist", async () => {
    expect((await dismiss({ categoryId: "missing" })).status).toBe(404);
  });
});
