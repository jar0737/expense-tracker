/**
 * Tenant isolation across every route under src/app/api (step 14, task 4).
 *
 * User A is the demo user with the full seed. User B has a little data of their own.
 * Every route and method must be listed in CASES below, or the coverage test fails:
 * - notFound: B uses an ID that belongs to A and gets 404; A's data stays as it was.
 *   Bulk entry is the one exception: it reports every bad entry at once in a 400.
 * - view: B reads; the answer is the same as before A had any data and names nothing of A.
 * - own: B changes only their own data; A's data stays as it was and the answer names nothing of A.
 * - exempt: the route holds no user data or is not reachable with a user session.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { atBerlinTime, monthOf } from "@/lib/dates";
import { prisma } from "@/server/db";
import { setMailTransport } from "@/server/mail/send";
import { collectUserData } from "@/server/services/account";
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
import { addGoal, categoryIdOf, routeParams } from "../../helpers/fixtures";

const NOW = new Date("2026-10-12T10:00:00Z");
const MONTH = "2026-10";
const MARKER = "Mandant-A-Markierung";
const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;
const API_DIR = path.resolve(import.meta.dirname, "../../../src/app/api");

type Handler = (request: Request, context: { params: Promise<unknown> }) => Promise<Response>;

interface UserA {
  userId: string;
  email: string;
  categoryId: string;
  transactionId: string;
  goalId: string;
  receiptId: string;
  ruleId: string;
  templateId: string;
  alertId: string;
}

interface UserB {
  userId: string;
  cookie: string;
  categoryId: string;
  transactionId: string;
  goalId: string;
  receiptId: string;
  ruleId: string;
  templateId: string;
}

interface Ctx {
  a: UserA;
  b: UserB;
}

interface Call {
  params?: Record<string, string>;
  query?: string;
  json?: unknown;
  form?: FormData;
  /** Defaults to user B. */
  cookie?: string;
}

type CallOf = (ctx: Ctx) => Call | Promise<Call>;

type Case =
  | { check: "notFound"; name: string; call: CallOf; perEntry?: boolean }
  | { check: "view"; name: string; call: CallOf }
  | { check: "own"; name: string; call: CallOf; status: number }
  | { check: "exempt"; reason: string };

const notFound = (name: string, call: CallOf, perEntry = false): Case => ({
  check: "notFound",
  name,
  call,
  perEntry,
});
const view = (call: CallOf = () => ({})): Case => ({
  check: "view",
  name: "reads only own data",
  call,
});
const own = (name: string, status: number, call: CallOf): Case => ({
  check: "own",
  name,
  call,
  status,
});
const exempt = (reason: string): Case => ({ check: "exempt", reason });

const expense = (categoryId: string) => ({
  type: "EXPENSE",
  amountCents: 1234,
  date: "2026-10-12",
  description: "Fremde Kategorie",
  categoryId,
});

function receiptForm(transactionId?: string): FormData {
  const bytes = readFileSync(path.join(import.meta.dirname, "../../fixtures/with-gps.jpg"));
  const form = new FormData();
  form.set("file", new File([bytes], "beleg.jpg"));
  if (transactionId) form.set("transactionId", transactionId);
  return form;
}

const CASES: Record<string, Case[]> = {
  "GET /api/alerts": [view(() => ({ query: "?open=false" }))],
  "POST /api/alerts/[id]/ack": [notFound("A's alert", ({ a }) => ({ params: { id: a.alertId } }))],

  "GET /api/analytics/category-change": [view(() => ({ query: `?month=${MONTH}` }))],
  "GET /api/analytics/daily": [view(() => ({ query: `?month=${MONTH}` }))],
  "GET /api/analytics/months": [view(() => ({ query: "?count=12" }))],
  "GET /api/analytics/weekdays": [view(() => ({ query: `?month=${MONTH}` }))],

  "GET /api/auth/[...all]": [
    exempt("Better Auth; sessions, verification and reset are covered in tests/app/api/auth"),
  ],
  "POST /api/auth/[...all]": [
    exempt("Better Auth; sessions, verification and reset are covered in tests/app/api/auth"),
  ],

  "GET /api/budgets/[month]": [view(() => ({ params: { month: MONTH } }))],
  "PUT /api/budgets/[month]": [
    notFound("budget for A's category", ({ a }) => ({
      params: { month: "2026-11" },
      json: { items: [{ categoryId: a.categoryId, amountCents: 1000 }] },
    })),
  ],
  "GET /api/budgets/history": [view(() => ({ query: "?months=12" }))],

  "GET /api/categories": [view()],
  "POST /api/categories": [
    own("creates a category of B", 201, () => ({ json: { name: "Neu bei B", kind: "EXPENSE" } })),
  ],
  "PATCH /api/categories/[id]": [
    notFound("A's category", ({ a }) => ({
      params: { id: a.categoryId },
      json: { name: "Geändert" },
    })),
  ],
  "DELETE /api/categories/[id]": [
    notFound("A's category", ({ a }) => ({ params: { id: a.categoryId } })),
    notFound("B's category moved to A's", ({ a, b }) => ({
      params: { id: b.categoryId },
      query: `?moveTo=${a.categoryId}`,
    })),
  ],

  "POST /api/cron/cleanup": [exempt("bearer token instead of a session; works for all users")],
  "POST /api/cron/month-close": [exempt("bearer token instead of a session; works for all users")],
  "POST /api/cron/recurring": [exempt("bearer token instead of a session; works for all users")],

  "GET /api/dashboard": [view(() => ({ query: `?month=${MONTH}` }))],

  "POST /api/export": [
    own("exports only B's data", 200, () => ({
      json: {
        format: "csv",
        include: { forecastMonths: 12, budgets: true, transactions: true, goals: true },
      },
    })),
  ],

  "GET /api/forecast": [view()],

  "GET /api/goals": [view()],
  "POST /api/goals": [
    own("creates a goal of B", 201, () => ({
      json: { name: "Rad", targetCents: 80000, targetDate: "2027-08-31" },
    })),
  ],
  "PATCH /api/goals/[id]": [
    notFound("A's goal", ({ a }) => ({ params: { id: a.goalId }, json: { name: "Geändert" } })),
  ],
  "DELETE /api/goals/[id]": [notFound("A's goal", ({ a }) => ({ params: { id: a.goalId } }))],
  "PUT /api/goals/shares": [
    notFound("share for A's goal", ({ a, b }) => ({
      json: {
        shares: [
          { goalId: b.goalId, sharePct: 0 },
          { goalId: a.goalId, sharePct: 100 },
        ],
      },
    })),
  ],
  "GET /api/goals/transfers": [view(() => ({ query: "?months=12" }))],

  "GET /api/health": [exempt("no user data")],

  "GET /api/me": [view()],
  "PATCH /api/me": [own("changes B's profile", 200, () => ({ json: { firstName: "Bea" } }))],
  "DELETE /api/me": [
    own("deletes only the own account", 204, async () => ({
      cookie: await createVerifiedSession("d@example.com"),
      json: { confirm: "LÖSCHEN", password: STRONG_PASSWORD },
    })),
  ],
  "POST /api/me/export": [own("exports only B's data", 200, () => ({}))],
  "PATCH /api/me/settings": [
    own("changes B's settings", 200, () => ({ json: { warnThresholdPct: 90, theme: "LIGHT" } })),
  ],

  "POST /api/receipts": [
    notFound("upload for A's booking", ({ a }) => ({ form: receiptForm(a.transactionId) })),
    own("uploads a receipt of B", 201, () => ({ form: receiptForm() })),
  ],
  "PATCH /api/receipts/[id]": [
    notFound("A's receipt", ({ a }) => ({
      params: { id: a.receiptId },
      json: { transactionId: null },
    })),
    notFound("B's receipt linked to A's booking", ({ a, b }) => ({
      params: { id: b.receiptId },
      json: { transactionId: a.transactionId },
    })),
  ],
  "DELETE /api/receipts/[id]": [
    notFound("A's receipt", ({ a }) => ({ params: { id: a.receiptId } })),
  ],
  "GET /api/receipts/[id]/url": [
    notFound("A's receipt", ({ a }) => ({ params: { id: a.receiptId } })),
  ],

  "GET /api/recommendations": [view()],
  "POST /api/recommendations/apply": [
    notFound("A's category", ({ a }) => ({
      json: { items: [{ categoryId: a.categoryId, amountCents: 1000 }] },
    })),
  ],
  "POST /api/recommendations/dismiss": [
    notFound("A's category", ({ a }) => ({ json: { categoryId: a.categoryId } })),
  ],

  "GET /api/recurring": [view()],
  "POST /api/recurring": [
    notFound("rule on A's category", ({ a }) => ({
      json: {
        type: "EXPENSE",
        amountCents: 1000,
        description: "Fremde Kategorie",
        categoryId: a.categoryId,
        frequency: "MONTHLY",
        startDate: "2026-10-12",
      },
    })),
  ],
  "PATCH /api/recurring/[id]": [
    notFound("A's rule", ({ a }) => ({ params: { id: a.ruleId }, json: { paused: true } })),
    notFound("B's rule moved to A's category", ({ a, b }) => ({
      params: { id: b.ruleId },
      json: { categoryId: a.categoryId },
    })),
  ],
  "DELETE /api/recurring/[id]": [notFound("A's rule", ({ a }) => ({ params: { id: a.ruleId } }))],

  "GET /api/templates": [view()],
  "POST /api/templates": [
    notFound("template on A's category", ({ a }) => ({
      json: { name: "Fremd", type: "EXPENSE", amountCents: 1000, categoryId: a.categoryId },
    })),
  ],
  "PATCH /api/templates/[id]": [
    notFound("A's template", ({ a }) => ({
      params: { id: a.templateId },
      json: { name: "Geändert" },
    })),
    notFound("B's template moved to A's category", ({ a, b }) => ({
      params: { id: b.templateId },
      json: { categoryId: a.categoryId },
    })),
  ],
  "DELETE /api/templates/[id]": [
    notFound("A's template", ({ a }) => ({ params: { id: a.templateId } })),
  ],
  "POST /api/templates/[id]/apply": [
    notFound("A's template", ({ a }) => ({ params: { id: a.templateId } })),
  ],

  "GET /api/transactions": [
    view(() => ({ query: `?month=${MONTH}` })),
    view(() => ({ query: `?q=${encodeURIComponent(MARKER)}` })),
  ],
  "POST /api/transactions": [
    notFound("booking on A's category", ({ a }) => ({ json: expense(a.categoryId) })),
  ],
  "PATCH /api/transactions/[id]": [
    notFound("A's booking", ({ a }) => ({
      params: { id: a.transactionId },
      json: { amountCents: 1 },
    })),
    notFound("B's booking moved to A's category", ({ a, b }) => ({
      params: { id: b.transactionId },
      json: { categoryId: a.categoryId },
    })),
  ],
  "DELETE /api/transactions/[id]": [
    notFound("A's booking", ({ a }) => ({ params: { id: a.transactionId } })),
  ],
  "POST /api/transactions/bulk": [
    // Bulk lists every bad entry in one 400, with the same text as for an unknown category.
    notFound(
      "bulk on A's category",
      ({ a }) => ({ json: { items: [expense(a.categoryId)] } }),
      true,
    ),
  ],
  "GET /api/transactions/summary": [view(() => ({ query: `?month=${MONTH}` }))],
};

// --- Route discovery -------------------------------------------------------------------------

interface Route {
  key: string;
  path: string;
  handler: Handler;
}

async function discoverRoutes(): Promise<Route[]> {
  const files = readdirSync(API_DIR, { recursive: true, encoding: "utf8" })
    .map((file) => file.replaceAll("\\", "/"))
    .filter((file) => file === "route.ts" || file.endsWith("/route.ts"))
    .sort();

  const routes: Route[] = [];
  for (const file of files) {
    const routePath = `/api/${file.slice(0, -"route.ts".length)}`.replace(/\/$/, "");
    const exports = (await import(path.join(API_DIR, file))) as Record<string, unknown>;
    for (const method of METHODS) {
      const handler = exports[method];
      if (typeof handler === "function") {
        routes.push({
          key: `${method} ${routePath}`,
          path: routePath,
          handler: handler as Handler,
        });
      }
    }
  }
  return routes;
}

const routes = await discoverRoutes();
const routeByKey = new Map(routes.map((route) => [route.key, route]));

/** Dynamic segments that name an object. `[month]` and catch-all segments do not. */
const hasObjectId = (routePath: string) => /\[(?!month\]|\.\.\.)[^\]]+\]/.test(routePath);

// --- Calling a route -------------------------------------------------------------------------

async function send(route: Route, call: Call, ctx: Ctx): Promise<Response> {
  const params = call.params ?? {};
  const url = route.path.replace(/\[([^\]]+)\]/g, (_, name: string) => {
    const value = params[name];
    if (value === undefined) throw new Error(`Missing param ${name} for ${route.key}`);
    return encodeURIComponent(value);
  });
  const method = route.key.split(" ")[0]!;
  const headers: Record<string, string> = { origin: BASE_URL, cookie: call.cookie ?? ctx.b.cookie };
  let body: BodyInit | undefined;
  if (call.form) body = call.form;
  else if (call.json !== undefined) {
    headers["content-type"] = "application/json";
    body = JSON.stringify(call.json);
  }
  const request = new Request(`${BASE_URL}${url}${call.query ?? ""}`, { method, headers, body });
  return route.handler(request, routeParams(params));
}

// --- What belongs to A -----------------------------------------------------------------------

type Fingerprint = Map<string, string>;

/** All of A's stored data as one entry per row, without the freshly signed receipt links. */
async function fingerprintOfA(userId: string): Promise<Fingerprint> {
  const { exportedAt: _exportedAt, ...data } = await collectUserData(userId, NOW);
  const rows = new Map<string, string>();
  for (const [section, value] of Object.entries(data)) {
    if (!Array.isArray(value)) {
      rows.set(section, JSON.stringify(value));
      continue;
    }
    for (const row of value as Record<string, unknown>[]) {
      if (typeof row.id !== "string") throw new Error(`Row without ID in ${section}`);
      const { url: _url, ...rest } = row;
      rows.set(`${section}:${String(row.id)}`, JSON.stringify(rest));
    }
  }
  return rows;
}

/** The rows of A that were added, removed or changed. */
function changedRows(before: Fingerprint, after: Fingerprint): string[] {
  const keys = new Set([...before.keys(), ...after.keys()]);
  return [...keys].filter((key) => before.get(key) !== after.get(key)).sort();
}

/** Strings that must never reach B: every ID of A, A's address and a marker text. */
function markersOf(fingerprint: Fingerprint, a: UserA): string[] {
  const ids = new Set<string>([a.userId]);
  for (const key of fingerprint.keys()) {
    const id = key.split(":")[1];
    if (id) ids.add(id);
  }
  return [...ids, a.email, MARKER];
}

function leaked(text: string, markers: string[]): string[] {
  return markers.filter((marker) => text.includes(marker));
}

// --- Fixtures --------------------------------------------------------------------------------

async function createUserB(): Promise<UserB> {
  const cookie = await createVerifiedSession("b@example.com");
  const { id: userId } = await prisma.user.findUniqueOrThrow({ where: { email: "b@example.com" } });
  const categoryId = await categoryIdOf(userId, "Freizeit");
  const bookedAt = atBerlinTime("2026-10-05");
  const { id: transactionId } = await prisma.transaction.create({
    data: {
      userId,
      categoryId,
      type: "EXPENSE",
      amountCents: 2500,
      bookedAt,
      month: monthOf(bookedAt),
      description: "Kino",
    },
  });
  const { id: ruleId } = await prisma.recurringRule.create({
    data: {
      userId,
      categoryId,
      type: "EXPENSE",
      amountCents: 999,
      description: "Streaming",
      frequency: "MONTHLY",
      startDate: atBerlinTime("2026-10-15"),
      nextRunDate: atBerlinTime("2026-10-15"),
    },
  });
  const { id: templateId } = await prisma.template.create({
    data: {
      userId,
      categoryId,
      name: "Kino",
      type: "EXPENSE",
      amountCents: 1200,
      description: "Kino",
    },
  });
  const { id: receiptId } = await prisma.receipt.create({
    data: {
      userId,
      storageKey: `users/${userId}/receipts/tenant-isolation`,
      fileName: "kino.jpg",
      mimeType: "image/jpeg",
      sizeBytes: 1,
    },
  });
  const goalId = await addGoal(userId, "Urlaub", { sharePct: 100 });
  return { userId, cookie, categoryId, transactionId, goalId, receiptId, ruleId, templateId };
}

async function createUserA(): Promise<UserA> {
  const userId = await seedDemoData();
  const categoryId = await categoryIdOf(userId, "Freizeit");
  const bookedAt = atBerlinTime("2026-10-10");
  await prisma.transaction.create({
    data: {
      userId,
      categoryId,
      type: "EXPENSE",
      amountCents: 4321,
      bookedAt,
      month: monthOf(bookedAt),
      description: MARKER,
      note: MARKER,
    },
  });
  const first = { where: { userId }, select: { id: true } } as const;
  const receipt = await prisma.receipt.findFirstOrThrow({
    where: { userId, transactionId: { not: null } },
    select: { id: true, transactionId: true },
  });
  // Signing in proves A's account works; B never gets this cookie.
  sessionCookie(await signIn(DEMO_EMAIL, DEMO_PASSWORD));
  return {
    userId,
    email: DEMO_EMAIL,
    categoryId,
    transactionId: receipt.transactionId!,
    receiptId: receipt.id,
    goalId: (await prisma.savingsGoal.findFirstOrThrow(first)).id,
    ruleId: (await prisma.recurringRule.findFirstOrThrow(first)).id,
    templateId: (await prisma.template.findFirstOrThrow(first)).id,
    alertId: (await prisma.alert.findFirstOrThrow(first)).id,
  };
}

// --- Tests -----------------------------------------------------------------------------------

describe("tenant isolation across all API routes", () => {
  const ctx = {} as Ctx;
  const viewsBeforeA = new Map<string, string>();
  let fingerprint: Fingerprint;
  let markers: string[];

  /** Changes to A since the last check. The next case compares from here, so only the culprit fails. */
  const changesToA = async () => {
    const after = await fingerprintOfA(ctx.a.userId);
    const changed = changedRows(fingerprint, after);
    fingerprint = after;
    return changed;
  };

  const viewCases = Object.entries(CASES).flatMap(([key, cases]) =>
    cases.flatMap((entry, index) => (entry.check === "view" ? [{ key, index, entry }] : [])),
  );
  const notFoundCases = Object.entries(CASES).flatMap(([key, cases]) =>
    cases.flatMap((entry) => (entry.check === "notFound" ? [{ key, entry }] : [])),
  );
  const ownCases = Object.entries(CASES).flatMap(([key, cases]) =>
    cases.flatMap((entry) => (entry.check === "own" ? [{ key, entry }] : [])),
  );

  beforeAll(async () => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    await resetDb();
    captureMails();
    ctx.b = await createUserB();

    // What B sees while A does not exist yet.
    for (const { key, index, entry } of viewCases) {
      const response = await send(routeByKey.get(key)!, await entry.call(ctx), ctx);
      expect(response.status, key).toBe(200);
      viewsBeforeA.set(`${key}#${index}`, await response.text());
    }

    ctx.a = await createUserA();
    fingerprint = await fingerprintOfA(ctx.a.userId);
    markers = markersOf(fingerprint, ctx.a);
  }, 120_000);

  afterAll(async () => {
    vi.useRealTimers();
    setMailTransport(undefined);
    await resetDb();
    await prisma.$disconnect();
  });

  describe("coverage", () => {
    it("finds the routes", () => {
      expect(routes.length).toBeGreaterThan(40);
    });

    it("has a case for every route and method under src/app/api", () => {
      const missing = routes.map((route) => route.key).filter((key) => !CASES[key]?.length);
      expect(missing, "Add these routes to CASES in tenant-isolation.test.ts").toEqual([]);
    });

    it("has no case for a route that does not exist", () => {
      const stale = Object.keys(CASES).filter((key) => !routeByKey.has(key));
      expect(stale).toEqual([]);
    });

    it("checks a foreign ID on every route with an ID", () => {
      const withoutCheck = routes
        .filter((route) => hasObjectId(route.path))
        .filter((route) => !CASES[route.key]?.some((entry) => entry.check === "notFound"))
        .map((route) => route.key);
      expect(withoutCheck).toEqual([]);
    });
  });

  it("A's IDs are real objects of A", () => {
    for (const id of [
      ctx.a.categoryId,
      ctx.a.transactionId,
      ctx.a.goalId,
      ctx.a.receiptId,
      ctx.a.ruleId,
      ctx.a.templateId,
      ctx.a.alertId,
    ]) {
      expect(markers).toContain(id);
    }
  });

  it.each(viewCases.map(({ key, index, entry }) => [key, index, entry] as const))(
    "%s (case %i) shows B the same as before A existed",
    async (key, index, entry) => {
      const response = await send(routeByKey.get(key)!, await entry.call(ctx), ctx);
      expect(response.status).toBe(200);
      const text = await response.text();
      expect(leaked(text, markers)).toEqual([]);
      expect(text).toBe(viewsBeforeA.get(`${key}#${index}`));
    },
  );

  it.each(notFoundCases.map(({ key, entry }) => [key, entry.name, entry] as const))(
    "%s with %s is refused and leaves A unchanged",
    async (key, _name, entry) => {
      const response = await send(routeByKey.get(key)!, await entry.call(ctx), ctx);
      const text = await response.text();
      const changed = await changesToA();
      if (entry.check === "notFound" && entry.perEntry) {
        expect(response.status, text).toBe(400);
        expect(JSON.parse(text).error.details.items[0].message).toBe("Kategorie nicht gefunden.");
      } else {
        expect(response.status, text).toBe(404);
        expect(JSON.parse(text).error.code).toBe("NOT_FOUND");
      }
      expect(leaked(text, markers)).toEqual([]);
      expect(changed).toEqual([]);
    },
  );

  it.each(ownCases.map(({ key, entry }) => [key, entry.name, entry] as const))(
    "%s %s and leaves A unchanged",
    async (key, _name, entry) => {
      const response = await send(routeByKey.get(key)!, await entry.call(ctx), ctx);
      const text = await response.text();
      const changed = await changesToA();
      expect(response.status, text).toBe(entry.status);
      expect(leaked(text, markers)).toEqual([]);
      expect(changed).toEqual([]);
    },
  );
});
