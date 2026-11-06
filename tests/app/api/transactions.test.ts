import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { POST as bulkRoute } from "@/app/api/transactions/bulk/route";
import { GET as listRoute, POST as createRoute } from "@/app/api/transactions/route";
import { GET as summaryRoute } from "@/app/api/transactions/summary/route";
import { DELETE as deleteRoute, PATCH as patchRoute } from "@/app/api/transactions/[id]/route";
import { prisma } from "@/server/db";
import { setMailTransport } from "@/server/mail/send";
import { captureMails, createVerifiedSession } from "../../helpers/auth";
import { resetDb } from "../../helpers/db";
import { addExpense, apiRequest, categoryIdOf, routeParams } from "../../helpers/fixtures";

const NO_PARAMS = routeParams({});

describe("transaction endpoints", () => {
  let cookieA: string;
  let cookieB: string;
  let userA: string;
  let userB: string;
  let categoryA: string;
  let categoryB: string;
  let bookingA: string;

  const post = (cookie: string | undefined, body: unknown) =>
    createRoute(apiRequest("/api/transactions", { method: "POST", cookie, body }), NO_PARAMS);

  const validBody = (categoryId: string, overrides: object = {}) => ({
    type: "EXPENSE",
    amountCents: 2450,
    date: "2026-10-12",
    description: "Kinokarten",
    categoryId,
    ...overrides,
  });

  beforeAll(async () => {
    await resetDb();
    captureMails();
    cookieA = await createVerifiedSession("a@example.com");
    cookieB = await createVerifiedSession("b@example.com");
    userA = (await prisma.user.findUniqueOrThrow({ where: { email: "a@example.com" } })).id;
    userB = (await prisma.user.findUniqueOrThrow({ where: { email: "b@example.com" } })).id;
    categoryA = await categoryIdOf(userA, "Freizeit");
    categoryB = await categoryIdOf(userB, "Freizeit");
  }, 30_000);

  beforeEach(async () => {
    await prisma.transaction.deleteMany();
    await prisma.recurringRule.deleteMany();
    bookingA = (await addExpense(userA, categoryA, 12345)).id;
  });

  afterAll(async () => {
    setMailTransport(undefined);
    await resetDb();
    await prisma.$disconnect();
  });

  describe("without a session", () => {
    const id = routeParams({ id: "x" });
    it.each([
      ["GET list", () => listRoute(apiRequest("/api/transactions"), NO_PARAMS)],
      ["POST", () => post(undefined, {})],
      [
        "POST bulk",
        () =>
          bulkRoute(
            apiRequest("/api/transactions/bulk", { method: "POST", body: { items: [] } }),
            NO_PARAMS,
          ),
      ],
      [
        "PATCH",
        () => patchRoute(apiRequest("/api/transactions/x", { method: "PATCH", body: {} }), id),
      ],
      ["DELETE", () => deleteRoute(apiRequest("/api/transactions/x", { method: "DELETE" }), id)],
      [
        "GET summary",
        () => summaryRoute(apiRequest("/api/transactions/summary?month=2026-10"), NO_PARAMS),
      ],
    ])("%s answers 401", async (_name, call) => {
      expect((await call()).status).toBe(401);
    });
  });

  describe("tenant separation", () => {
    it("GET list shows no foreign bookings, even when asked for a foreign category", async () => {
      const all = await listRoute(apiRequest("/api/transactions", { cookie: cookieB }), NO_PARAMS);
      expect((await all.json()).items).toEqual([]);

      const byCategory = await listRoute(
        apiRequest(`/api/transactions?categoryId=${categoryA}`, { cookie: cookieB }),
        NO_PARAMS,
      );
      expect((await byCategory.json()).items).toEqual([]);
    });

    it("POST refuses a foreign category with 404", async () => {
      const response = await post(cookieB, validBody(categoryA));
      expect(response.status).toBe(404);
      expect(await prisma.transaction.count({ where: { userId: userB } })).toBe(0);
    });

    it("POST ignores a userId in the body", async () => {
      const response = await post(cookieB, validBody(categoryB, { userId: userA }));
      expect(response.status).toBe(201);
      expect(await prisma.transaction.count({ where: { userId: userB } })).toBe(1);
      expect(await prisma.transaction.count({ where: { userId: userA } })).toBe(1);
    });

    it("POST bulk refuses a foreign category and saves nothing", async () => {
      const response = await bulkRoute(
        apiRequest("/api/transactions/bulk", {
          method: "POST",
          cookie: cookieB,
          body: { items: [validBody(categoryB), validBody(categoryA)] },
        }),
        NO_PARAMS,
      );
      expect(response.status).toBe(400);
      expect(await prisma.transaction.count({ where: { userId: userB } })).toBe(0);
    });

    it("PATCH answers 404 for a foreign booking and changes nothing", async () => {
      const response = await patchRoute(
        apiRequest(`/api/transactions/${bookingA}`, {
          method: "PATCH",
          cookie: cookieB,
          body: { amountCents: 1 },
        }),
        routeParams({ id: bookingA }),
      );
      expect(response.status).toBe(404);
      const booking = await prisma.transaction.findUniqueOrThrow({ where: { id: bookingA } });
      expect(booking.amountCents).toBe(12345);
    });

    it("PATCH refuses to move an own booking into a foreign category", async () => {
      const own = await addExpense(userB, categoryB, 100);
      const response = await patchRoute(
        apiRequest(`/api/transactions/${own.id}`, {
          method: "PATCH",
          cookie: cookieB,
          body: { categoryId: categoryA },
        }),
        routeParams({ id: own.id }),
      );
      expect(response.status).toBe(404);
    });

    it("DELETE answers 404 for a foreign booking and keeps it", async () => {
      const response = await deleteRoute(
        apiRequest(`/api/transactions/${bookingA}`, { method: "DELETE", cookie: cookieB }),
        routeParams({ id: bookingA }),
      );
      expect(response.status).toBe(404);
      expect(await prisma.transaction.count({ where: { id: bookingA } })).toBe(1);
    });

    it("GET summary counts only own bookings", async () => {
      const response = await summaryRoute(
        apiRequest("/api/transactions/summary?month=2026-10", { cookie: cookieB }),
        NO_PARAMS,
      );
      expect(await response.json()).toMatchObject({ count: 0, expenseCents: 0 });
    });
  });

  describe("own requests", () => {
    it("creates, changes and deletes a booking", async () => {
      const created = await post(cookieA, validBody(categoryA));
      expect(created.status).toBe(201);
      const { transaction, budgetImpact, alerts } = await created.json();
      expect(budgetImpact.categoryId).toBe(categoryA);
      expect(alerts).toEqual([]);

      const patched = await patchRoute(
        apiRequest(`/api/transactions/${transaction.id}`, {
          method: "PATCH",
          cookie: cookieA,
          body: { description: "  Neu  ", note: null },
        }),
        routeParams({ id: transaction.id }),
      );
      expect((await patched.json()).transaction.description).toBe("Neu");

      const deleted = await deleteRoute(
        apiRequest(`/api/transactions/${transaction.id}`, { method: "DELETE", cookie: cookieA }),
        routeParams({ id: transaction.id }),
      );
      expect(deleted.status).toBe(200);
    });

    it("answers 400 with the German message for the wrong kind", async () => {
      const gehalt = await categoryIdOf(userA, "Gehalt");
      const response = await post(cookieA, validBody(gehalt));
      expect(response.status).toBe(400);
      expect((await response.json()).error.message).toBe(
        "Diese Kategorie gehört nicht zu Ausgaben.",
      );
    });

    it("pages through the list over the endpoint", async () => {
      await addExpense(userA, categoryA, 100);
      await addExpense(userA, categoryA, 200);
      const first = await (
        await listRoute(apiRequest("/api/transactions?limit=2", { cookie: cookieA }), NO_PARAMS)
      ).json();
      expect(first.items).toHaveLength(2);

      const second = await (
        await listRoute(
          apiRequest(`/api/transactions?limit=2&cursor=${first.nextCursor}`, { cookie: cookieA }),
          NO_PARAMS,
        )
      ).json();
      expect(second.items).toHaveLength(1);
      expect(second.nextCursor).toBeNull();
    });

    it("answers 400 for a broken cursor", async () => {
      const response = await listRoute(
        apiRequest("/api/transactions?cursor=kaputt", { cookie: cookieA }),
        NO_PARAMS,
      );
      expect(response.status).toBe(400);
    });
  });

  describe("validation limits", () => {
    const inOneYear = () => {
      const date = new Date();
      date.setUTCFullYear(date.getUTCFullYear() + 1);
      date.setUTCDate(date.getUTCDate() - 1);
      return date.toISOString().slice(0, 10);
    };
    const inTwoYears = () => {
      const date = new Date();
      date.setUTCFullYear(date.getUTCFullYear() + 2);
      return date.toISOString().slice(0, 10);
    };

    it.each([
      ["amount 1", { amountCents: 1 }],
      ["amount 100.000.000", { amountCents: 100_000_000 }],
      ["description of 120 characters", { description: "x".repeat(120) }],
      ["note of 1.000 characters", { note: "x".repeat(1000) }],
      ["a date with a time", { date: "2026-10-12T18:30:00+02:00" }],
    ])("accepts %s", async (_name, overrides) => {
      expect((await post(cookieA, validBody(categoryA, overrides))).status).toBe(201);
    });

    it("accepts a date just under one year ahead", async () => {
      const body = validBody(categoryA, { date: inOneYear() });
      expect((await post(cookieA, body)).status).toBe(201);
    });

    it.each([
      ["amount 0", { amountCents: 0 }],
      ["amount above the limit", { amountCents: 100_000_001 }],
      ["a fractional amount", { amountCents: 12.5 }],
      ["a negative amount", { amountCents: -5 }],
      ["an amount as text", { amountCents: "100" }],
      ["an empty description", { description: "   " }],
      ["a description of 121 characters", { description: "x".repeat(121) }],
      ["a note of 1.001 characters", { note: "x".repeat(1001) }],
      ["an impossible date", { date: "2026-02-30" }],
      ["a date in the wrong format", { date: "12.10.2026" }],
      ["an unknown type", { type: "ANDERS" }],
    ])("refuses %s", async (_name, overrides) => {
      const response = await post(cookieA, validBody(categoryA, overrides));
      expect(response.status).toBe(400);
      expect((await response.json()).error.code).toBe("VALIDATION_ERROR");
    });

    it("refuses a date more than one year ahead", async () => {
      const response = await post(cookieA, validBody(categoryA, { date: inTwoYears() }));
      expect(response.status).toBe(400);
    });

    it("answers 400 for an empty PATCH", async () => {
      const response = await patchRoute(
        apiRequest(`/api/transactions/${bookingA}`, {
          method: "PATCH",
          cookie: cookieA,
          body: {},
        }),
        routeParams({ id: bookingA }),
      );
      expect(response.status).toBe(400);
    });

    it("answers 400 for a summary without a month", async () => {
      const response = await summaryRoute(
        apiRequest("/api/transactions/summary", { cookie: cookieA }),
        NO_PARAMS,
      );
      expect(response.status).toBe(400);
    });
  });

  describe("bulk", () => {
    const bulk = (items: unknown[]) =>
      bulkRoute(
        apiRequest("/api/transactions/bulk", {
          method: "POST",
          cookie: cookieA,
          body: { items },
        }),
        NO_PARAMS,
      );

    it("saves nothing and names index and field for each bad entry", async () => {
      const before = await prisma.transaction.count();
      const response = await bulk([
        validBody(categoryA),
        validBody(categoryA, { amountCents: 0 }),
        validBody(categoryA),
        validBody(categoryA, { description: "" }),
      ]);
      expect(response.status).toBe(400);
      const { error } = await response.json();
      expect(
        error.details.items.map((item: { index: number; field: string }) => [
          item.index,
          item.field,
        ]),
      ).toEqual([
        [1, "amountCents"],
        [3, "description"],
      ]);
      expect(await prisma.transaction.count()).toBe(before);
    });

    it("saves all good entries", async () => {
      const before = await prisma.transaction.count();
      const response = await bulk([validBody(categoryA), validBody(categoryA)]);
      expect(response.status).toBe(201);
      expect((await response.json()).count).toBe(2);
      expect(await prisma.transaction.count()).toBe(before + 2);
    });

    it("takes up to 100 entries and refuses more or none", async () => {
      expect((await bulk(new Array(100).fill(validBody(categoryA)))).status).toBe(201);
      expect((await bulk(new Array(101).fill(validBody(categoryA)))).status).toBe(400);
      expect((await bulk([])).status).toBe(400);
    });
  });
});
