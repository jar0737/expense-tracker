import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { GET as getHistory } from "@/app/api/budgets/history/route";
import { GET as getBudgets, PUT as putBudgets } from "@/app/api/budgets/[month]/route";
import { GET as listRoute, POST as createRoute } from "@/app/api/categories/route";
import { DELETE as deleteRoute, PATCH as patchRoute } from "@/app/api/categories/[id]/route";
import { prisma } from "@/server/db";
import { setMailTransport } from "@/server/mail/send";
import { captureMails, createVerifiedSession } from "../../helpers/auth";
import { resetDb } from "../../helpers/db";
import { addExpense, apiRequest, categoryIdOf, routeParams } from "../../helpers/fixtures";

const NO_PARAMS = routeParams({});
const FUTURE_MONTH = "2099-01";

describe("category and budget endpoints", () => {
  let cookieA: string;
  let cookieB: string;
  let userA: string;
  let userB: string;
  let categoryA: string;
  let otherCategoryA: string;
  let categoryB: string;

  beforeAll(async () => {
    await resetDb();
    captureMails();
    cookieA = await createVerifiedSession("a@example.com");
    cookieB = await createVerifiedSession("b@example.com");
    userA = (await prisma.user.findUniqueOrThrow({ where: { email: "a@example.com" } })).id;
    userB = (await prisma.user.findUniqueOrThrow({ where: { email: "b@example.com" } })).id;
    categoryB = await categoryIdOf(userB, "Freizeit");
  }, 30_000);

  // Each test gets a fresh pair of categories for A, because some delete them.
  beforeEach(async () => {
    await prisma.transaction.deleteMany();
    await prisma.categoryBudget.deleteMany();
    await prisma.category.deleteMany({ where: { userId: userA, name: { startsWith: "Test" } } });
    const create = (name: string) =>
      prisma.category.create({
        data: { userId: userA, name, color: "#3987E5", kind: "EXPENSE" },
      });
    categoryA = (await create("Test 1")).id;
    otherCategoryA = (await create("Test 2")).id;
  });

  afterAll(async () => {
    setMailTransport(undefined);
    await resetDb();
    await prisma.$disconnect();
  });

  describe("without a session", () => {
    it.each([
      ["GET /categories", () => listRoute(apiRequest("/api/categories"), NO_PARAMS)],
      [
        "POST /categories",
        () =>
          createRoute(
            apiRequest("/api/categories", { method: "POST", body: { name: "X", kind: "INCOME" } }),
            NO_PARAMS,
          ),
      ],
      [
        "PATCH /categories/:id",
        () =>
          patchRoute(
            apiRequest("/api/categories/x", { method: "PATCH", body: { name: "X" } }),
            routeParams({ id: "x" }),
          ),
      ],
      [
        "DELETE /categories/:id",
        () =>
          deleteRoute(
            apiRequest("/api/categories/x", { method: "DELETE" }),
            routeParams({ id: "x" }),
          ),
      ],
      [
        "GET /budgets/:month",
        () => getBudgets(apiRequest("/api/budgets/2026-10"), routeParams({ month: "2026-10" })),
      ],
      [
        "PUT /budgets/:month",
        () =>
          putBudgets(
            apiRequest("/api/budgets/2026-10", { method: "PUT", body: { items: [] } }),
            routeParams({ month: "2026-10" }),
          ),
      ],
      ["GET /budgets/history", () => getHistory(apiRequest("/api/budgets/history"), NO_PARAMS)],
    ])("%s answers 401", async (_name, call) => {
      expect((await call()).status).toBe(401);
    });
  });

  describe("tenant separation", () => {
    it("GET /categories shows only own categories", async () => {
      const response = await listRoute(
        apiRequest("/api/categories", { cookie: cookieB }),
        NO_PARAMS,
      );
      const body = await response.json();
      const ids = body.items.map((item: { id: string }) => item.id);
      expect(ids).toContain(categoryB);
      expect(ids).not.toContain(categoryA);
    });

    it("POST /categories ignores a userId in the body", async () => {
      const response = await createRoute(
        apiRequest("/api/categories", {
          method: "POST",
          cookie: cookieB,
          body: { name: "Fremd", kind: "EXPENSE", userId: userA },
        }),
        NO_PARAMS,
      );
      expect(response.status).toBe(201);
      const created = await prisma.category.findFirstOrThrow({ where: { name: "Fremd" } });
      expect(created.userId).toBe(userB);
      await prisma.category.delete({ where: { id: created.id } });
    });

    it("PATCH /categories/:id answers 404 for a foreign category and changes nothing", async () => {
      const response = await patchRoute(
        apiRequest(`/api/categories/${categoryA}`, {
          method: "PATCH",
          cookie: cookieB,
          body: { name: "Gekapert" },
        }),
        routeParams({ id: categoryA }),
      );
      expect(response.status).toBe(404);
      const category = await prisma.category.findUniqueOrThrow({ where: { id: categoryA } });
      expect(category.name).toBe("Test 1");
    });

    it("DELETE /categories/:id answers 404 for a foreign category and keeps it", async () => {
      const response = await deleteRoute(
        apiRequest(`/api/categories/${categoryA}`, { method: "DELETE", cookie: cookieB }),
        routeParams({ id: categoryA }),
      );
      expect(response.status).toBe(404);
      expect(await prisma.category.count({ where: { id: categoryA } })).toBe(1);
    });

    it("DELETE refuses a foreign category as moveTo and moves nothing", async () => {
      await addExpense(userB, categoryB, 500);
      const response = await deleteRoute(
        apiRequest(`/api/categories/${categoryB}?moveTo=${categoryA}`, {
          method: "DELETE",
          cookie: cookieB,
        }),
        routeParams({ id: categoryB }),
      );
      expect(response.status).toBe(404);
      expect(await prisma.transaction.count({ where: { categoryId: categoryB } })).toBe(1);
      expect(await prisma.transaction.count({ where: { categoryId: categoryA } })).toBe(0);
    });

    it("GET /budgets/:month shows neither foreign categories nor foreign spending", async () => {
      await addExpense(userA, categoryA, 12345);
      const response = await getBudgets(
        apiRequest("/api/budgets/2026-10", { cookie: cookieB }),
        routeParams({ month: "2026-10" }),
      );
      const body = await response.json();
      expect(body.spentCents).toBe(0);
      expect(JSON.stringify(body)).not.toContain(categoryA);
    });

    it("PUT /budgets/:month answers 404 for a foreign category and writes nothing", async () => {
      const response = await putBudgets(
        apiRequest(`/api/budgets/${FUTURE_MONTH}`, {
          method: "PUT",
          cookie: cookieB,
          body: { items: [{ categoryId: categoryA, amountCents: 100 }] },
        }),
        routeParams({ month: FUTURE_MONTH }),
      );
      expect(response.status).toBe(404);
      expect(await prisma.categoryBudget.count({ where: { categoryId: categoryA } })).toBe(0);
    });

    it("GET /budgets/history shows only own categories", async () => {
      const response = await getHistory(
        apiRequest("/api/budgets/history", { cookie: cookieB }),
        NO_PARAMS,
      );
      expect(JSON.stringify(await response.json())).not.toContain(categoryA);
    });
  });

  describe("own requests", () => {
    it("creates, renames and deletes a category", async () => {
      const created = await createRoute(
        apiRequest("/api/categories", {
          method: "POST",
          cookie: cookieA,
          body: { name: "  Test neu  ", kind: "EXPENSE", budgetCents: 5000 },
        }),
        NO_PARAMS,
      );
      expect(created.status).toBe(201);
      const { id, name, budgetCents } = await created.json();
      expect(name).toBe("Test neu");
      expect(budgetCents).toBe(5000);

      const patched = await patchRoute(
        apiRequest(`/api/categories/${id}`, {
          method: "PATCH",
          cookie: cookieA,
          body: { name: "Test anders" },
        }),
        routeParams({ id }),
      );
      expect((await patched.json()).name).toBe("Test anders");

      const deleted = await deleteRoute(
        apiRequest(`/api/categories/${id}`, { method: "DELETE", cookie: cookieA }),
        routeParams({ id }),
      );
      expect(deleted.status).toBe(204);
    });

    it("answers 409 in the API format for a duplicate name", async () => {
      const response = await createRoute(
        apiRequest("/api/categories", {
          method: "POST",
          cookie: cookieA,
          body: { name: "Test 1", kind: "EXPENSE" },
        }),
        NO_PARAMS,
      );
      expect(response.status).toBe(409);
      expect((await response.json()).error.message).toBe("Diese Kategorie gibt es schon.");
    });

    it("gives the counts on DELETE without moveTo, and moves with moveTo", async () => {
      await addExpense(userA, categoryA, 500);
      const path = `/api/categories/${categoryA}`;

      const refused = await deleteRoute(
        apiRequest(path, { method: "DELETE", cookie: cookieA }),
        routeParams({ id: categoryA }),
      );
      expect(refused.status).toBe(409);
      expect((await refused.json()).error.details).toEqual({
        transactionCount: 1,
        ruleCount: 0,
        templateCount: 0,
      });

      const moved = await deleteRoute(
        apiRequest(`${path}?moveTo=${otherCategoryA}`, { method: "DELETE", cookie: cookieA }),
        routeParams({ id: categoryA }),
      );
      expect(moved.status).toBe(204);
      expect(await prisma.transaction.count({ where: { categoryId: otherCategoryA } })).toBe(1);
    });

    it("sets budgets and answers 409 for a past month", async () => {
      const body = { items: [{ categoryId: categoryA, amountCents: 7000 }] };
      const future = await putBudgets(
        apiRequest(`/api/budgets/${FUTURE_MONTH}`, { method: "PUT", cookie: cookieA, body }),
        routeParams({ month: FUTURE_MONTH }),
      );
      expect(future.status).toBe(200);
      const view = await future.json();
      expect(view.categories.find((c: { id: string }) => c.id === categoryA).budgetCents).toBe(
        7000,
      );

      const past = await putBudgets(
        apiRequest("/api/budgets/2020-01", { method: "PUT", cookie: cookieA, body }),
        routeParams({ month: "2020-01" }),
      );
      expect(past.status).toBe(409);
    });
  });

  describe("validation", () => {
    it.each([
      [{ name: "", kind: "EXPENSE" }],
      [{ name: "X", kind: "ANDERS" }],
      [{ name: "X", kind: "EXPENSE", color: "#000000" }],
      [{ name: "X", kind: "EXPENSE", budgetCents: 1.5 }],
      [{ name: "X", kind: "EXPENSE", budgetCents: -1 }],
      [{ name: "x".repeat(51), kind: "EXPENSE" }],
    ])("POST /categories answers 400 for %j", async (body) => {
      const response = await createRoute(
        apiRequest("/api/categories", { method: "POST", cookie: cookieA, body }),
        NO_PARAMS,
      );
      expect(response.status).toBe(400);
      expect((await response.json()).error.code).toBe("VALIDATION_ERROR");
    });

    it("answers 400 for a body that is no JSON", async () => {
      const request = new Request("http://localhost:3000/api/categories", {
        method: "POST",
        headers: { origin: "http://localhost:3000", cookie: cookieA },
        body: "{kaputt",
      });
      expect((await createRoute(request, NO_PARAMS)).status).toBe(400);
    });

    it("answers 400 for an empty PATCH", async () => {
      const response = await patchRoute(
        apiRequest(`/api/categories/${categoryA}`, {
          method: "PATCH",
          cookie: cookieA,
          body: {},
        }),
        routeParams({ id: categoryA }),
      );
      expect(response.status).toBe(400);
    });

    it.each(["2026-13", "2026-1", "abc"])(
      "GET /budgets answers 400 for month %s",
      async (month) => {
        const response = await getBudgets(
          apiRequest(`/api/budgets/${month}`, { cookie: cookieA }),
          routeParams({ month }),
        );
        expect(response.status).toBe(400);
      },
    );

    it("PUT /budgets answers 400 for a category listed twice", async () => {
      const response = await putBudgets(
        apiRequest(`/api/budgets/${FUTURE_MONTH}`, {
          method: "PUT",
          cookie: cookieA,
          body: {
            items: [
              { categoryId: categoryA, amountCents: 1 },
              { categoryId: categoryA, amountCents: 2 },
            ],
          },
        }),
        routeParams({ month: FUTURE_MONTH }),
      );
      expect(response.status).toBe(400);
    });

    it.each(["0", "25", "abc"])(
      "GET /budgets/history answers 400 for months=%s",
      async (months) => {
        const response = await getHistory(
          apiRequest(`/api/budgets/history?months=${months}`, { cookie: cookieA }),
          NO_PARAMS,
        );
        expect(response.status).toBe(400);
      },
    );
  });
});
