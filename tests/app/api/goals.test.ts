import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { POST as cronRoute } from "@/app/api/cron/month-close/route";
import { GET as dashboardRoute } from "@/app/api/dashboard/route";
import { GET as listRoute, POST as createRoute } from "@/app/api/goals/route";
import { DELETE as archiveRoute, PATCH as patchRoute } from "@/app/api/goals/[id]/route";
import { PUT as sharesRoute } from "@/app/api/goals/shares/route";
import { GET as transfersRoute } from "@/app/api/goals/transfers/route";
import { addMonths, atBerlinTime, berlinDay, monthOf } from "@/lib/dates";
import { env } from "@/lib/env";
import { prisma } from "@/server/db";
import { closeMonth } from "@/server/jobs/month-close";
import { setMailTransport } from "@/server/mail/send";
import { lockGoals } from "@/server/services/goal-balances";
import { getTransfers } from "@/server/services/goals";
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
const NEXT_YEAR = `${Number(berlinDay(new Date()).slice(0, 4)) + 1}-06-30`;

describe("savings goal endpoints", () => {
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
    await prisma.savingsTransfer.deleteMany();
    await prisma.monthClose.deleteMany();
    await prisma.savingsGoal.deleteMany();
    await prisma.transaction.deleteMany();
    await prisma.categoryBudget.deleteMany();
  });

  afterAll(async () => {
    setMailTransport(undefined);
    await resetDb();
    await prisma.$disconnect();
  });

  const list = async (cookie = cookieA) =>
    (await listRoute(apiRequest("/api/goals", { cookie }), NO_PARAMS)).json();
  const create = (body: unknown, cookie = cookieA) =>
    createRoute(apiRequest("/api/goals", { method: "POST", cookie, body }), NO_PARAMS);
  const patch = (id: string, body: unknown, cookie = cookieA) =>
    patchRoute(
      apiRequest(`/api/goals/${id}`, { method: "PATCH", cookie, body }),
      routeParams({ id }),
    );
  const archive = (id: string, cookie = cookieA) =>
    archiveRoute(apiRequest(`/api/goals/${id}`, { method: "DELETE", cookie }), routeParams({ id }));
  const setShares = (shares: unknown, cookie = cookieA) =>
    sharesRoute(
      apiRequest("/api/goals/shares", { method: "PUT", cookie, body: { shares } }),
      NO_PARAMS,
    );
  const sharesByName = async () =>
    Object.fromEntries(
      (await list()).items.map((goal: { name: string; sharePct: number }) => [
        goal.name,
        goal.sharePct,
      ]),
    );
  const newGoal = (name: string, extra = {}) => ({
    name,
    targetCents: 120000,
    targetDate: NEXT_YEAR,
    ...extra,
  });

  it.each([
    ["GET /goals", () => listRoute(apiRequest("/api/goals"), NO_PARAMS)],
    ["POST /goals", () => create({}, "")],
    ["PATCH /goals/:id", () => patch("x", {}, "")],
    ["DELETE /goals/:id", () => archive("x", "")],
    ["PUT /goals/shares", () => setShares([], "")],
    ["GET /goals/transfers", () => transfersRoute(apiRequest("/api/goals/transfers"), NO_PARAMS)],
  ])("%s answers 401 without a session", async (_name, call) => {
    expect((await call()).status).toBe(401);
  });

  describe("creating", () => {
    it("stores the start amount and gives the first goal everything", async () => {
      const response = await create(newGoal("Urlaub", { startCents: 48000 }));

      expect(response.status).toBe(201);
      expect(await response.json()).toMatchObject({
        name: "Urlaub",
        targetCents: 120000,
        targetDate: NEXT_YEAR,
        currentCents: 48000,
        pct: 40,
        sharePct: 100,
        projectedAtTargetDateCents: null,
        projectedReachMonth: null,
        status: null,
      });
      expect(await prisma.savingsTransfer.findMany()).toMatchObject([
        { source: "START", amountCents: 48000, monthCloseId: null },
      ]);
    });

    it("cuts the other shares in proportion", async () => {
      await addGoal(userA, "Notgroschen", { sharePct: 70 });
      await addGoal(userA, "Urlaub", { sharePct: 30 });
      await create(newGoal("Fahrrad"));
      expect(await sharesByName()).toEqual({ Notgroschen: 47, Urlaub: 20, Fahrrad: 33 });
    });

    it("waits for a running change of the shares, so the sum stays at 100", async () => {
      const second = await prisma.$transaction(async (tx) => {
        await lockGoals(tx, userA);
        const pending = create(newGoal("Zweites"));
        // Long enough for the request to reach the lock and to finish without one.
        await new Promise((resolve) => setTimeout(resolve, 400));
        await tx.savingsGoal.create({
          data: {
            userId: userA,
            name: "Erstes",
            targetCents: 1000,
            targetDate: atBerlinTime(NEXT_YEAR),
            sharePct: 100,
          },
        });
        return { pending };
      });
      expect((await second.pending).status).toBe(201);
      expect(await sharesByName()).toEqual({ Erstes: 50, Zweites: 50 });
    });

    it.each([
      ["an empty name", { name: "  " }],
      ["a target of 0", { targetCents: 0 }],
      ["a fraction of a cent", { targetCents: 10.5 }],
      ["a date that does not exist", { targetDate: "2027-02-30" }],
      ["a negative start", { startCents: -1 }],
      ["a target date today", { targetDate: berlinDay(new Date()) }],
      ["a target date out of reach", { targetDate: "2999-01-01" }],
    ])("rejects %s", async (_name, extra) => {
      const response = await create(newGoal("Ziel", extra));
      expect(response.status).toBe(400);
      expect((await response.json()).error.code).toBe("VALIDATION_ERROR");
    });

    it("stops at 20 active goals", async () => {
      for (let i = 0; i < 20; i++) await addGoal(userA, `Ziel ${i}`, { sharePct: 5 });
      expect((await create(newGoal("Zu viel"))).status).toBe(409);
    });
  });

  describe("listing", () => {
    it("has balances from all transfers and the total", async () => {
      await addGoal(userA, "Notgroschen", { targetCents: 500000, startCents: 314000 });
      await addGoal(userA, "Urlaub", { targetCents: 120000, startCents: 48000 });

      const body = await list();

      expect(body.totalCents).toBe(362000);
      expect(body.nextCursor).toBeNull();
      expect(
        body.items.map((goal: { currentCents: number; pct: number }) => [
          goal.currentCents,
          goal.pct,
        ]),
      ).toEqual([
        [314000, 63],
        [48000, 40],
      ]);
    });

    it("shows nothing of another user", async () => {
      await addGoal(userA, "Notgroschen");
      expect(await list(cookieB)).toEqual({ items: [], nextCursor: null, totalCents: 0 });
    });
  });

  describe("changing", () => {
    it("changes name, target and date", async () => {
      const id = await addGoal(userA, "Alt", { startCents: 5000 });
      const response = await patch(id, {
        name: "Neu",
        targetCents: 10000,
        targetDate: NEXT_YEAR,
      });
      expect(await response.json()).toMatchObject({
        name: "Neu",
        targetCents: 10000,
        targetDate: NEXT_YEAR,
        pct: 50,
      });
    });

    it.each([
      ["nothing at all", {}],
      ["a date in the past", { targetDate: "2020-01-01" }],
      ["an unknown field", { sharePct: 100 }],
    ])("rejects %s", async (_name, body) => {
      const id = await addGoal(userA, "Ziel");
      expect((await patch(id, body)).status).toBe(400);
    });

    it("hides goals of another user", async () => {
      const id = await addGoal(userA, "Ziel von A");
      expect((await patch(id, { name: "Gekapert" }, cookieB)).status).toBe(404);
      expect(await prisma.savingsGoal.findUnique({ where: { id } })).toMatchObject({
        name: "Ziel von A",
      });
    });

    it("no longer finds an archived goal", async () => {
      const id = await addGoal(userA, "Ziel");
      await archive(id);
      expect((await patch(id, { name: "Neu" })).status).toBe(404);
    });
  });

  describe("archiving", () => {
    it("passes the share on and keeps the transfers", async () => {
      const id = await addGoal(userA, "Weg", { sharePct: 40, startCents: 1000 });
      await addGoal(userA, "Groß", { sharePct: 40 });
      await addGoal(userA, "Klein", { sharePct: 20 });

      expect((await archive(id)).status).toBe(204);

      expect(await sharesByName()).toEqual({ Groß: 67, Klein: 33 });
      expect(await prisma.savingsTransfer.count({ where: { goalId: id } })).toBe(1);
    });

    it("works for the last goal", async () => {
      const id = await addGoal(userA, "Einziges");
      expect((await archive(id)).status).toBe(204);
      expect((await list()).items).toEqual([]);
    });

    it("hides goals of another user", async () => {
      const id = await addGoal(userA, "Ziel von A");
      expect((await archive(id, cookieB)).status).toBe(404);
      expect((await list()).items).toHaveLength(1);
    });
  });

  describe("shares", () => {
    it("sets all shares at once", async () => {
      const a = await addGoal(userA, "A", { sharePct: 50 });
      const b = await addGoal(userA, "B", { sharePct: 50 });
      const response = await setShares([
        { goalId: a, sharePct: 85 },
        { goalId: b, sharePct: 15 },
      ]);
      expect(response.status).toBe(200);
      expect(await sharesByName()).toEqual({ A: 85, B: 15 });
    });

    it("rejects a sum other than 100, a missing, a double and a negative share", async () => {
      const a = await addGoal(userA, "A", { sharePct: 50 });
      const b = await addGoal(userA, "B", { sharePct: 50 });
      for (const shares of [
        [
          { goalId: a, sharePct: 70 },
          { goalId: b, sharePct: 20 },
        ],
        [{ goalId: a, sharePct: 100 }],
        [
          { goalId: a, sharePct: 50 },
          { goalId: a, sharePct: 50 },
        ],
        [
          { goalId: a, sharePct: 110 },
          { goalId: b, sharePct: -10 },
        ],
        [],
      ]) {
        expect((await setShares(shares)).status).toBe(400);
      }
      expect(await sharesByName()).toEqual({ A: 50, B: 50 });
    });

    it("answers 404 for an archived goal and for one of another user", async () => {
      const a = await addGoal(userA, "A", { sharePct: 100 });
      const archived = await addGoal(userA, "Archiviert", { sharePct: 0 });
      await archive(archived);
      expect((await setShares([{ goalId: archived, sharePct: 100 }])).status).toBe(404);
      expect((await setShares([{ goalId: a, sharePct: 100 }], cookieB)).status).toBe(404);
    });
  });

  describe("transfers", () => {
    it("lists every closed month with its reason", async () => {
      await addBudget(categoryA, 10000, "2026-04");
      await addExpense(userA, categoryA, 12000, "2026-05-02");
      await addExpense(userA, categoryA, 10000, "2026-06-02");
      await addExpense(userA, categoryA, 4000, "2026-08-02");
      for (const month of ["2026-05", "2026-06", "2026-07"]) await closeMonth(userA, month);
      await closeMonth(userA, "2026-08");
      const goalId = await addGoal(userA, "Notgroschen");
      await addExpense(userA, categoryA, 1000, "2026-09-02");
      await closeMonth(userA, "2026-09");

      const { months } = await getTransfers(userA, 6, atBerlinTime("2026-10-12"));

      expect(months).toEqual([
        { month: "2026-05", rolloverCents: 0, reason: "OVER_BUDGET", goals: [] },
        { month: "2026-06", rolloverCents: 0, reason: "NOTHING_LEFT", goals: [] },
        { month: "2026-07", rolloverCents: 0, reason: "NO_BOOKINGS", goals: [] },
        { month: "2026-08", rolloverCents: 6000, reason: "NO_OPEN_GOAL", goals: [] },
        {
          month: "2026-09",
          rolloverCents: 9000,
          reason: null,
          goals: [{ goalId, name: "Notgroschen", amountCents: 9000 }],
        },
      ]);
    });

    it("limits the months, and shows nothing of another user", async () => {
      const last = addMonths(monthOf(new Date()), -1);
      await addExpense(userA, categoryA, 1000, `${last}-02`);
      await closeMonth(userA, last);
      const get = async (query: string, cookie: string) =>
        transfersRoute(apiRequest(`/api/goals/transfers${query}`, { cookie }), NO_PARAMS);

      expect((await (await get("?months=1", cookieA)).json()).months).toHaveLength(1);
      expect((await (await get("", cookieB)).json()).months).toEqual([]);
      expect((await get("?months=0", cookieA)).status).toBe(400);
      expect((await get("?months=25", cookieA)).status).toBe(400);
    });
  });

  describe("closing", () => {
    const lastMonth = addMonths(monthOf(new Date()), -1);
    const cron = (token?: string) =>
      cronRoute(
        new Request("http://localhost:3000/api/cron/month-close", {
          method: "POST",
          headers: token ? { authorization: `Bearer ${token}` } : {},
        }),
      );

    beforeEach(async () => {
      await addBudget(categoryA, 10000, lastMonth);
      await addExpense(userA, categoryA, 4000, `${lastMonth}-02`);
      await addGoal(userA, "Notgroschen");
    });

    it("runs from the cron endpoint with the secret only", async () => {
      expect((await cron()).status).toBe(401);
      expect((await cron("wrong-secret-wrong-secret")).status).toBe(401);
      expect(await prisma.monthClose.count()).toBe(0);

      const response = await cron(env.CRON_SECRET);
      expect(await response.json()).toEqual({ closed: 1 });
      expect(await (await cron(env.CRON_SECRET)).json()).toEqual({ closed: 0 });
    });

    it("happens when the dashboard is loaded", async () => {
      const response = await dashboardRoute(
        apiRequest("/api/dashboard", { cookie: cookieA }),
        NO_PARAMS,
      );
      expect(await response.json()).toMatchObject({
        goal: { currentCents: 6000, lastTransferCents: 6000 },
      });
      expect(await prisma.monthClose.count()).toBe(1);
    });

    it("leaves other users alone when the dashboard is loaded", async () => {
      await dashboardRoute(apiRequest("/api/dashboard", { cookie: cookieB }), NO_PARAMS);
      expect(await prisma.monthClose.count()).toBe(0);
    });
  });
});
