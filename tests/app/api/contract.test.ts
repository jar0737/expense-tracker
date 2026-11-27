/**
 * The API contract in src/lib/api against the real routes (step 14, task 9).
 *
 * - Every route and method has an operation, and docs/openapi.yaml is up to date.
 * - Every operation is called at least once with the seed data; the answer has a documented
 *   status and matches its response schema exactly (strict objects: no unknown fields).
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { z } from "zod";
import { errorBody } from "@/lib/api/common";
import { openApiYaml, errorStatuses } from "@/lib/api/openapi";
import { operations, routeKeyOf, type Operation } from "@/lib/api/operations";
import { atBerlinTime, monthOf } from "@/lib/dates";
import { prisma } from "@/server/db";
import { setMailTransport } from "@/server/mail/send";
import { DEMO_EMAIL, DEMO_PASSWORD, seedDemoData } from "../../../prisma/seed";
import {
  BASE_URL,
  STRONG_PASSWORD,
  captureMails,
  createVerifiedSession,
  sessionCookie,
  signIn,
} from "../../helpers/auth";
import { resetDb } from "../../helpers/db";
import { routeParams } from "../../helpers/fixtures";
import { discoverRoutes, fillPath, type Route } from "../../helpers/routes";

const NOW = new Date("2026-10-12T10:00:00Z");
const OPENAPI_FILE = path.resolve(import.meta.dirname, "../../../.claude/docs/openapi.yaml");

interface Ids {
  freizeit: string;
  gehalt: string;
  septemberBooking: string;
  octoberBooking: string;
  bookingWithoutReceipt: string;
  receipt: string;
  rule: string;
  template: string;
  alert: string;
  goals: string[];
  spare: {
    booking: string;
    category: string;
    rule: string;
    template: string;
    goal: string;
    receipt: string;
  };
}

interface Ctx {
  demo: string;
  fresh: string;
  ids: Ids;
}

interface Sample {
  name: string;
  status: number;
  params?: (ctx: Ctx) => Record<string, string>;
  query?: string | ((ctx: Ctx) => string);
  json?: (ctx: Ctx) => unknown;
  form?: (ctx: Ctx) => FormData;
  /** "demo" by default; "fresh" is a new user without data; "cron" sends the bearer token. */
  as?: "demo" | "fresh" | "none" | "cron" | ((ctx: Ctx) => Promise<string>);
}

const expense = (categoryId: string, extra: Record<string, unknown> = {}) => ({
  type: "EXPENSE",
  amountCents: 1250,
  date: "2026-10-12",
  description: "Kaffee",
  categoryId,
  ...extra,
});

const receiptForm = () => {
  const bytes = readFileSync(path.join(import.meta.dirname, "../../fixtures/with-gps.jpg"));
  const form = new FormData();
  form.set("file", new File([bytes], "beleg.jpg"));
  return form;
};

/** Calls per operation, in the order they run. Later samples may rely on earlier changes. */
const SAMPLES: Record<string, Sample[]> = {
  "GET /api/auth/{path}": [
    { name: "get-session", status: 200, params: () => ({ path: "get-session" }) },
  ],
  "POST /api/auth/{path}": [
    {
      name: "sign-in with a wrong password",
      status: 401,
      as: "none",
      params: () => ({ path: "sign-in/email" }),
      json: () => ({ email: DEMO_EMAIL, password: "Falsches-Passwort-1" }),
    },
    {
      name: "sign-in",
      status: 200,
      as: "none",
      params: () => ({ path: "sign-in/email" }),
      json: () => ({ email: DEMO_EMAIL, password: DEMO_PASSWORD }),
    },
  ],
  "GET /api/me": [
    { name: "profile", status: 200 },
    { name: "without session", status: 401, as: "none" },
  ],
  "PATCH /api/me": [
    { name: "first name", status: 200, json: () => ({ firstName: "Jaro", lastName: "" }) },
  ],
  "PATCH /api/me/settings": [
    { name: "settings", status: 200, json: () => ({ showHelp: false, monthlyTotalCents: 220000 }) },
    { name: "invalid threshold", status: 400, json: () => ({ warnThresholdPct: 83 }) },
  ],
  "POST /api/me/export": [{ name: "data export", status: 200 }],

  "GET /api/categories": [
    { name: "all", status: 200 },
    { name: "expenses", status: 200, query: "?kind=EXPENSE" },
  ],
  "POST /api/categories": [
    {
      name: "with budget",
      status: 201,
      json: () => ({ name: "Haustier", kind: "EXPENSE", budgetCents: 3000 }),
    },
    { name: "duplicate", status: 409, json: () => ({ name: "Freizeit", kind: "EXPENSE" }) },
  ],
  "PATCH /api/categories/{id}": [
    {
      name: "rename",
      status: 200,
      params: ({ ids }) => ({ id: ids.spare.category }),
      json: () => ({ name: "Hobby" }),
    },
  ],
  "DELETE /api/categories/{id}": [
    { name: "in use without moveTo", status: 409, params: ({ ids }) => ({ id: ids.freizeit }) },
    { name: "unused", status: 204, params: ({ ids }) => ({ id: ids.spare.category }) },
  ],
  "GET /api/budgets/{month}": [
    { name: "October", status: 200, params: () => ({ month: "2026-10" }) },
    { name: "fresh user", status: 200, as: "fresh", params: () => ({ month: "2026-10" }) },
    { name: "bad month", status: 400, params: () => ({ month: "2026-13" }) },
  ],
  "PUT /api/budgets/{month}": [
    {
      name: "from November",
      status: 200,
      params: () => ({ month: "2026-11" }),
      json: ({ ids }) => ({ items: [{ categoryId: ids.freizeit, amountCents: 21000 }] }),
    },
  ],
  "GET /api/budgets/history": [{ name: "12 months", status: 200, query: "?months=12" }],

  "GET /api/transactions": [
    { name: "October", status: 200, query: "?month=2026-10&limit=5" },
    { name: "search", status: 200, query: "?q=rewe" },
  ],
  "POST /api/transactions": [
    { name: "expense", status: 201, json: ({ ids }) => expense(ids.freizeit) },
    {
      name: "income",
      status: 201,
      json: ({ ids }) => ({ ...expense(ids.gehalt), type: "INCOME", description: "Bonus" }),
    },
    {
      name: "recurring",
      status: 201,
      json: ({ ids }) =>
        expense(ids.freizeit, { recurring: { frequency: "MONTHLY" }, note: "Abo" }),
    },
    { name: "invalid", status: 400, json: () => ({ type: "EXPENSE" }) },
    { name: "unknown category", status: 404, json: () => expense("gibt-es-nicht") },
  ],
  "PATCH /api/transactions/{id}": [
    {
      name: "in a closed month",
      status: 200,
      params: ({ ids }) => ({ id: ids.septemberBooking }),
      json: () => ({ note: "nachgetragen" }),
    },
    {
      name: "unknown",
      status: 404,
      params: () => ({ id: "gibt-es-nicht" }),
      json: () => ({ note: "x" }),
    },
  ],
  "DELETE /api/transactions/{id}": [
    { name: "delete", status: 200, params: ({ ids }) => ({ id: ids.spare.booking }) },
  ],
  "POST /api/transactions/bulk": [
    {
      name: "two bookings",
      status: 201,
      json: ({ ids }) => ({ items: [expense(ids.freizeit), expense(ids.freizeit)] }),
    },
    {
      name: "with a bad entry",
      status: 400,
      json: ({ ids }) => ({ items: [expense(ids.freizeit), {}] }),
    },
  ],
  "GET /api/transactions/summary": [{ name: "October", status: 200, query: "?month=2026-10" }],

  "GET /api/recurring": [{ name: "all", status: 200 }],
  "POST /api/recurring": [
    {
      name: "weekly",
      status: 201,
      json: ({ ids }) => ({
        type: "EXPENSE",
        amountCents: 900,
        description: "Wochenmarkt",
        categoryId: ids.freizeit,
        frequency: "WEEKLY",
        startDate: "2026-10-20",
        endDate: "2027-03-31",
      }),
    },
  ],
  "PATCH /api/recurring/{id}": [
    {
      name: "pause",
      status: 200,
      params: ({ ids }) => ({ id: ids.rule }),
      json: () => ({ paused: true }),
    },
  ],
  "DELETE /api/recurring/{id}": [
    { name: "delete", status: 204, params: ({ ids }) => ({ id: ids.spare.rule }) },
  ],
  "GET /api/templates": [{ name: "all", status: 200 }],
  "POST /api/templates": [
    {
      name: "new",
      status: 201,
      json: ({ ids }) => ({
        name: "Kino",
        type: "EXPENSE",
        amountCents: 1400,
        categoryId: ids.freizeit,
      }),
    },
  ],
  "PATCH /api/templates/{id}": [
    {
      name: "amount",
      status: 200,
      params: ({ ids }) => ({ id: ids.template }),
      json: () => ({ amountCents: 7000 }),
    },
  ],
  "DELETE /api/templates/{id}": [
    { name: "delete", status: 204, params: ({ ids }) => ({ id: ids.spare.template }) },
  ],
  "POST /api/templates/{id}/apply": [
    { name: "without body", status: 201, params: ({ ids }) => ({ id: ids.template }) },
    {
      name: "other amount",
      status: 201,
      params: ({ ids }) => ({ id: ids.template }),
      json: () => ({ amountCents: 5900 }),
    },
  ],

  "POST /api/receipts": [
    { name: "upload", status: 201, form: () => receiptForm() },
    {
      name: "for a booking that has one",
      status: 409,
      form: ({ ids }) => {
        const form = receiptForm();
        form.set("transactionId", ids.octoberBooking);
        return form;
      },
    },
  ],
  "PATCH /api/receipts/{id}": [
    {
      name: "link",
      status: 200,
      params: ({ ids }) => ({ id: ids.spare.receipt }),
      json: ({ ids }) => ({ transactionId: ids.bookingWithoutReceipt }),
    },
    {
      name: "unlink",
      status: 200,
      params: ({ ids }) => ({ id: ids.spare.receipt }),
      json: () => ({ transactionId: null }),
    },
  ],
  "DELETE /api/receipts/{id}": [
    { name: "delete", status: 204, params: ({ ids }) => ({ id: ids.spare.receipt }) },
  ],
  "GET /api/receipts/{id}/url": [
    { name: "link", status: 200, params: ({ ids }) => ({ id: ids.receipt }) },
  ],

  "GET /api/dashboard": [
    { name: "October", status: 200, query: "?month=2026-10" },
    { name: "fresh user", status: 200, as: "fresh" },
  ],
  "GET /api/analytics/months": [
    { name: "12 months", status: 200, query: "?count=12" },
    { name: "fresh user", status: 200, as: "fresh" },
  ],
  "GET /api/analytics/daily": [{ name: "October", status: 200, query: "?month=2026-10" }],
  "GET /api/analytics/weekdays": [{ name: "October", status: 200, query: "?month=2026-10" }],
  "GET /api/analytics/category-change": [
    { name: "October", status: 200, query: "?month=2026-10" },
    { name: "missing month", status: 400 },
  ],

  "GET /api/goals": [
    { name: "all", status: 200 },
    { name: "fresh user", status: 200, as: "fresh" },
  ],
  "POST /api/goals": [
    {
      name: "with start amount",
      status: 201,
      json: () => ({
        name: "Fahrrad",
        targetCents: 90000,
        targetDate: "2027-09-30",
        startCents: 10000,
      }),
    },
  ],
  "PATCH /api/goals/{id}": [
    {
      name: "rename",
      status: 200,
      params: ({ ids }) => ({ id: ids.goals[0]! }),
      json: () => ({ name: "Rücklage" }),
    },
  ],
  "DELETE /api/goals/{id}": [
    { name: "archive", status: 204, params: ({ ids }) => ({ id: ids.spare.goal }) },
  ],
  "PUT /api/goals/shares": [
    {
      name: "all to the first goal",
      status: 200,
      // Earlier samples archive one goal and add another, so the active goals are read now.
      json: async () => {
        const user = await prisma.user.findUniqueOrThrow({ where: { email: DEMO_EMAIL } });
        const active = await prisma.savingsGoal.findMany({
          where: { userId: user.id, archivedAt: null },
          orderBy: { createdAt: "asc" },
        });
        return {
          shares: active.map((goal, index) => ({
            goalId: goal.id,
            sharePct: index === 0 ? 100 : 0,
          })),
        };
      },
    },
  ],
  "GET /api/goals/transfers": [{ name: "12 months", status: 200, query: "?months=12" }],

  "GET /api/forecast": [
    { name: "12 months", status: 200 },
    { name: "fresh user", status: 200, as: "fresh", query: "?months=3" },
  ],
  "GET /api/recommendations": [
    { name: "demo", status: 200 },
    { name: "too little history", status: 200, as: "fresh" },
  ],
  "POST /api/recommendations/apply": [
    {
      name: "Freizeit",
      status: 200,
      json: ({ ids }) => ({ items: [{ categoryId: ids.freizeit, amountCents: 24000 }] }),
    },
  ],
  "POST /api/recommendations/dismiss": [
    { name: "Freizeit", status: 200, json: ({ ids }) => ({ categoryId: ids.freizeit }) },
  ],
  "GET /api/alerts": [
    { name: "all", status: 200 },
    { name: "open", status: 200, query: "?open=true" },
  ],
  "POST /api/alerts/{id}/ack": [
    { name: "acknowledge", status: 200, params: ({ ids }) => ({ id: ids.alert }) },
  ],
  "POST /api/export": [
    {
      name: "CSV",
      status: 200,
      json: () => ({ format: "csv", include: { budgets: true, transactions: true, goals: true } }),
    },
  ],

  "GET /api/health": [{ name: "ok", status: 200, as: "none" }],
  "POST /api/cron/recurring": [
    { name: "run", status: 200, as: "cron" },
    { name: "without token", status: 401, as: "none" },
  ],
  "POST /api/cron/month-close": [{ name: "run", status: 200, as: "cron" }],
  "POST /api/cron/cleanup": [{ name: "run", status: 200, as: "cron" }],

  "DELETE /api/me": [
    {
      name: "another account",
      status: 204,
      as: async () => createVerifiedSession("weg@example.com"),
      json: () => ({ confirm: "LÖSCHEN", password: STRONG_PASSWORD }),
    },
  ],
};

const keyOf = (operation: Operation) => `${operation.method.toUpperCase()} ${operation.path}`;

async function demoIds(userId: string): Promise<Ids> {
  const category = (name: string) => prisma.category.findFirstOrThrow({ where: { userId, name } });
  const freizeit = (await category("Freizeit")).id;
  const booking = (data: { month: string; description: string; bookedAt: Date }) =>
    prisma.transaction.create({
      data: { userId, categoryId: freizeit, type: "EXPENSE", amountCents: 500, ...data },
    });
  const spareBooking = await booking({
    month: "2026-10",
    description: "Zum Löschen",
    bookedAt: atBerlinTime("2026-10-10"),
  });
  const receipt = await prisma.receipt.findFirstOrThrow({
    where: { userId, transactionId: { not: null } },
  });
  const goals = await prisma.savingsGoal.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
  });
  const spareGoal = await prisma.savingsGoal.create({
    data: {
      userId,
      name: "Zum Archivieren",
      targetCents: 10000,
      targetDate: atBerlinTime("2027-12-31"),
      sharePct: 0,
    },
  });
  const unused = await prisma.category.create({
    data: { userId, name: "Leer", color: "#3987E5", kind: "EXPENSE", sortOrder: 99 },
  });
  const rule = await prisma.recurringRule.findFirstOrThrow({ where: { userId } });
  const spareRule = await prisma.recurringRule.create({
    data: {
      userId,
      categoryId: freizeit,
      type: "EXPENSE",
      amountCents: 100,
      description: "Zum Löschen",
      frequency: "MONTHLY",
      startDate: atBerlinTime("2026-11-05"),
      nextRunDate: atBerlinTime("2026-11-05"),
    },
  });
  const template = await prisma.template.findFirstOrThrow({ where: { userId } });
  const spareTemplate = await prisma.template.create({
    data: {
      userId,
      categoryId: freizeit,
      name: "Zum Löschen",
      type: "EXPENSE",
      amountCents: 100,
      description: "x",
    },
  });
  const spareReceipt = await prisma.receipt.create({
    data: {
      userId,
      storageKey: `users/${userId}/receipts/contract-test`,
      fileName: "zettel.jpg",
      mimeType: "image/jpeg",
      sizeBytes: 1,
    },
  });
  const withoutReceipt = await prisma.transaction.findFirstOrThrow({
    where: { userId, month: "2026-10", receipt: null, recurringRuleId: null },
  });
  return {
    freizeit,
    gehalt: (await category("Gehalt")).id,
    septemberBooking: (
      await prisma.transaction.findFirstOrThrow({ where: { userId, month: "2026-09" } })
    ).id,
    octoberBooking: receipt.transactionId!,
    bookingWithoutReceipt: withoutReceipt.id,
    receipt: receipt.id,
    rule: rule.id,
    template: template.id,
    alert: (await prisma.alert.findFirstOrThrow({ where: { userId } })).id,
    goals: [...goals.map((goal) => goal.id), spareGoal.id],
    spare: {
      booking: spareBooking.id,
      category: unused.id,
      rule: spareRule.id,
      template: spareTemplate.id,
      goal: spareGoal.id,
      receipt: spareReceipt.id,
    },
  };
}

describe("API contract", async () => {
  const routes = await discoverRoutes();
  const routeByKey = new Map(routes.map((route) => [route.key, route]));
  const ctx = {} as Ctx;

  beforeAll(async () => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    await resetDb();
    captureMails();
    const demoUser = await seedDemoData();
    ctx.demo = sessionCookie(await signIn(DEMO_EMAIL, DEMO_PASSWORD));
    ctx.fresh = await createVerifiedSession("neu@example.com");
    ctx.ids = await demoIds(demoUser);
  }, 120_000);

  afterAll(async () => {
    vi.useRealTimers();
    setMailTransport(undefined);
    await resetDb();
    await prisma.$disconnect();
  });

  async function send(operation: Operation, sample: Sample): Promise<Response> {
    const route: Route = routeByKey.get(routeKeyOf(operation))!;
    const params = sample.params?.(ctx) ?? {};
    const routePath = fillPath(route.path, { ...params, all: params.path ?? "" }).replaceAll(
      "%2F",
      "/",
    );
    const query = typeof sample.query === "function" ? sample.query(ctx) : (sample.query ?? "");
    const headers: Record<string, string> = { origin: BASE_URL };
    const as = sample.as ?? "demo";
    if (as === "demo") headers.cookie = ctx.demo;
    if (as === "fresh") headers.cookie = ctx.fresh;
    if (as === "cron") headers.authorization = `Bearer ${process.env.CRON_SECRET}`;
    if (typeof as === "function") headers.cookie = await as(ctx);
    let body: BodyInit | undefined;
    if (sample.form) body = sample.form(ctx);
    else if (sample.json) {
      headers["content-type"] = "application/json";
      body = JSON.stringify(await sample.json(ctx));
    }
    const request = new Request(`${BASE_URL}${routePath}${query}`, {
      method: operation.method.toUpperCase(),
      headers,
      body,
    });
    const handlerParams = route.path.includes("[...all]")
      ? { all: (params.path ?? "").split("/") }
      : params;
    return route.handler(request, routeParams(handlerParams));
  }

  describe("coverage", () => {
    it("has an operation for every route and method, and none without a route", () => {
      const routeKeys = routes
        .map((route) => route.key)
        .filter((key) => !key.includes("/api/[...path]"));
      expect(operations.map(routeKeyOf).sort()).toEqual(routeKeys.sort());
    });

    it("has no operation twice", () => {
      const keys = operations.map(keyOf);
      expect(keys.length).toBe(new Set(keys).size);
    });

    it("calls every operation with a success status at least once", () => {
      const missing = operations
        .filter((operation) => {
          const successes = Object.keys(operation.responses).map(Number);
          return !(SAMPLES[keyOf(operation)] ?? []).some((sample) =>
            successes.includes(sample.status),
          );
        })
        .map(keyOf);
      expect(missing).toEqual([]);
      expect(
        Object.keys(SAMPLES).filter((key) => !operations.some((op) => keyOf(op) === key)),
      ).toEqual([]);
    });

    it("keeps docs/openapi.yaml up to date (run pnpm openapi)", () => {
      expect(readFileSync(OPENAPI_FILE, "utf8")).toBe(openApiYaml());
    });
  });

  const runs = operations.flatMap((operation) =>
    (SAMPLES[keyOf(operation)] ?? []).map(
      (sample) => [keyOf(operation), sample.name, operation, sample] as const,
    ),
  );
  // The account deletion runs last, so it cannot take data from the other samples.
  runs.sort(([a], [b]) => Number(a === "DELETE /api/me") - Number(b === "DELETE /api/me"));

  it.each(runs)("%s (%s) answers as documented", async (_key, _name, operation, sample) => {
    const response = await send(operation, sample);
    const text = await response.text();
    expect(response.status, text).toBe(sample.status);

    const documented = operation.responses[response.status];
    if (!documented) {
      expect(errorStatuses(operation), `status ${response.status} is not documented`).toContain(
        response.status,
      );
      errorBody.parse(JSON.parse(text));
      return;
    }
    if (documented.schema) {
      const result = (documented.schema as z.ZodType).safeParse(JSON.parse(text));
      expect(result.success ? [] : result.error.issues).toEqual([]);
    } else if (documented.contentType) {
      const type = response.headers.get("content-type") ?? "";
      expect(
        documented.contentType.some((expected) => type.startsWith(expected)),
        type,
      ).toBe(true);
    }
    // monthOf keeps the fixed time honest: every sample runs on 12.10.2026.
    expect(monthOf(new Date())).toBe("2026-10");
  });
});
