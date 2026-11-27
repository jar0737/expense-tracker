/**
 * pnpm bench: response times of every read endpoint with the seed data (step 14, task 6).
 *
 *   pnpm bench                          calls the route handlers in this process, then checks
 *                                       every SQL query they ran with EXPLAIN
 *   pnpm bench --url http://localhost:3000
 *                                       measures over HTTP against a running server
 *                                       (pnpm build && pnpm start)
 *
 * Needs the demo user from `pnpm db:seed` in the database from DATABASE_URL. Ends with exit
 * code 1 if an endpoint's p95 reaches 200 ms or a query finds no usable index.
 */
import "dotenv/config";
import { readdirSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";

// One line per request would bury the table; warnings and errors still show.
process.env.LOG_LEVEL = "warn";

const LIMIT_MS = 200;
const WARMUP = 3;
const RUNS = 20;
const MONTH = "2026-10";
const DEMO_EMAIL = "demo@expenses.local";
const DEMO_PASSWORD = "Demo-Passwort-2026";
const ORIGIN = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
const API_DIR = path.resolve(import.meta.dirname, "../src/app/api");

const urlFlag = process.argv.indexOf("--url");
const baseUrl = urlFlag >= 0 ? process.argv[urlFlag + 1] : undefined;
if (urlFlag >= 0 && !baseUrl)
  throw new Error("--url braucht eine Adresse, etwa http://localhost:3000");

// --- Database client that records every query ------------------------------------------------

interface QueryEvent {
  query: string;
  params: string;
}
const queries = new Map<string, QueryEvent>();
let recording = false;
/** Queries and their database time during the current call. */
const perCall = { count: 0, dbMs: 0 };

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
  log: [{ emit: "event", level: "query" }],
});
prisma.$on("query", (event) => {
  perCall.count += 1;
  perCall.dbMs += Number(event.duration);
  if (recording && !queries.has(event.query)) queries.set(event.query, event);
});
// src/server/db.ts reuses this client outside production, so the app's queries are recorded too.
(globalThis as unknown as { prisma?: PrismaClient }).prisma = prisma;

// --- Endpoints -------------------------------------------------------------------------------

interface Endpoint {
  /** Route file, as under src/app/api, for example "transactions/[id]". */
  route: string;
  url: string;
  params?: Record<string, string | string[]>;
}

async function endpoints(): Promise<Endpoint[]> {
  const demo = await prisma.user.findUniqueOrThrow({ where: { email: DEMO_EMAIL } }).catch(() => {
    throw new Error(`Kein Demo-Nutzer in der Datenbank. Erst "pnpm db:seed" ausführen.`);
  });
  const receipt = await prisma.receipt.findFirstOrThrow({ where: { userId: demo.id } });
  const freizeit = await prisma.category.findFirstOrThrow({
    where: { userId: demo.id, name: "Freizeit" },
  });
  return [
    { route: "health", url: "/api/health" },
    { route: "auth/[...all]", url: "/api/auth/get-session", params: { all: ["get-session"] } },
    { route: "me", url: "/api/me" },
    { route: "dashboard", url: `/api/dashboard?month=${MONTH}` },
    { route: "transactions", url: `/api/transactions?month=${MONTH}` },
    { route: "transactions", url: `/api/transactions?month=${MONTH}&categoryId=${freizeit.id}` },
    { route: "transactions", url: "/api/transactions?q=rewe" },
    { route: "transactions", url: "/api/transactions?limit=100" },
    { route: "transactions/summary", url: `/api/transactions/summary?month=${MONTH}` },
    { route: "categories", url: "/api/categories" },
    { route: "budgets/[month]", url: `/api/budgets/${MONTH}`, params: { month: MONTH } },
    { route: "budgets/history", url: "/api/budgets/history?months=12" },
    { route: "recurring", url: "/api/recurring" },
    { route: "templates", url: "/api/templates" },
    {
      route: "receipts/[id]/url",
      url: `/api/receipts/${receipt.id}/url`,
      params: { id: receipt.id },
    },
    { route: "analytics/months", url: "/api/analytics/months?count=12" },
    { route: "analytics/daily", url: `/api/analytics/daily?month=${MONTH}` },
    { route: "analytics/weekdays", url: `/api/analytics/weekdays?month=${MONTH}` },
    { route: "analytics/category-change", url: `/api/analytics/category-change?month=${MONTH}` },
    { route: "goals", url: "/api/goals" },
    { route: "goals/transfers", url: "/api/goals/transfers?months=12" },
    { route: "forecast", url: "/api/forecast?months=12" },
    { route: "recommendations", url: "/api/recommendations" },
    { route: "alerts", url: "/api/alerts" },
  ];
}

/** Every route file with a GET handler must be in the list, so new read endpoints get measured. */
function assertAllReadRoutesListed(list: Endpoint[]) {
  const listed = new Set(list.map((endpoint) => endpoint.route));
  const files = readdirSync(API_DIR, { recursive: true, encoding: "utf8" })
    .map((file) => file.replaceAll("\\", "/"))
    .filter((file) => file.endsWith("route.ts"))
    .map((file) => file.slice(0, -"/route.ts".length));
  return files.filter((route) => !listed.has(route) && route !== "[...path]");
}

// --- Calling -------------------------------------------------------------------------------------

type Call = (url: string, endpoint: Endpoint) => Promise<Response>;

type Handler = (request: Request, context: { params: Promise<unknown> }) => Promise<Response>;

async function inProcess(): Promise<{ call: Call; cookie: string }> {
  const load = async (route: string) =>
    (await import(pathToFileURL(path.join(API_DIR, route, "route.ts")).href)) as Record<
      string,
      Handler | undefined
    >;
  const authRoute = await load("auth/[...all]");
  const signIn = await authRoute.POST!(
    new Request(`${ORIGIN}/api/auth/sign-in/email`, {
      method: "POST",
      headers: { origin: ORIGIN, "content-type": "application/json" },
      body: JSON.stringify({ email: DEMO_EMAIL, password: DEMO_PASSWORD }),
    }),
    { params: Promise.resolve({ all: ["sign-in", "email"] }) },
  );
  const cookie = sessionCookie(signIn);
  const modules = new Map<string, Record<string, Handler | undefined>>();
  return {
    cookie,
    call: async (url, endpoint) => {
      if (!modules.has(endpoint.route)) modules.set(endpoint.route, await load(endpoint.route));
      const handler = modules.get(endpoint.route)!.GET!;
      const request = new Request(`${ORIGIN}${url}`, { headers: { origin: ORIGIN, cookie } });
      return handler(request, { params: Promise.resolve(endpoint.params ?? {}) });
    },
  };
}

async function overHttp(base: string): Promise<{ call: Call; cookie: string }> {
  const signIn = await fetch(`${base}/api/auth/sign-in/email`, {
    method: "POST",
    headers: { origin: ORIGIN, "content-type": "application/json" },
    body: JSON.stringify({ email: DEMO_EMAIL, password: DEMO_PASSWORD }),
  });
  const cookie = sessionCookie(signIn);
  return {
    cookie,
    call: (url) => fetch(`${base}${url}`, { headers: { origin: ORIGIN, cookie } }),
  };
}

function sessionCookie(response: Response): string {
  const cookie = response.headers
    .getSetCookie()
    .map((value) => value.split(";")[0]!)
    .find((value) => value.includes("session_token"));
  if (!cookie) throw new Error(`Anmeldung als Demo-Nutzer fehlgeschlagen (${response.status}).`);
  return cookie;
}

// --- Measuring -----------------------------------------------------------------------------------

interface Result {
  url: string;
  min: number;
  median: number;
  p95: number;
  max: number;
  /** Queries per call and their summed database time, measured in the process only. */
  queries: number;
  dbMs: number;
}

const percentile = (sorted: number[], p: number) =>
  sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)]!;

async function measure(call: Call, endpoint: Endpoint): Promise<Result> {
  const once = async () => {
    const started = performance.now();
    const response = await call(endpoint.url, endpoint);
    await response.arrayBuffer();
    if (response.status !== 200) throw new Error(`${endpoint.url} antwortet ${response.status}`);
    return performance.now() - started;
  };
  for (let i = 0; i < WARMUP; i++) await once();
  const times: number[] = [];
  perCall.count = 0;
  perCall.dbMs = 0;
  for (let i = 0; i < RUNS; i++) times.push(await once());
  times.sort((a, b) => a - b);
  return {
    queries: perCall.count / RUNS,
    dbMs: perCall.dbMs / RUNS,
    url: endpoint.url,
    min: times[0]!,
    median: percentile(times, 50),
    p95: percentile(times, 95),
    max: times.at(-1)!,
  };
}

// --- EXPLAIN -------------------------------------------------------------------------------------

interface PlanNode {
  "Node Type": string;
  "Relation Name"?: string;
  Plans?: PlanNode[];
}

function seqScans(node: PlanNode): string[] {
  const own = node["Node Type"] === "Seq Scan" ? [node["Relation Name"] ?? "?"] : [];
  return [...own, ...(node.Plans ?? []).flatMap(seqScans)];
}

/** Runs EXPLAIN with sequential scans switched off: a Seq Scan that remains has no usable index. */
async function explainAll(): Promise<{ query: string; tables: string[] }[]> {
  const findings: { query: string; tables: string[] }[] = [];
  for (const { query, params } of queries.values()) {
    if (!/^\s*SELECT/i.test(query) || !/\bFROM\b/i.test(query)) continue;
    const values = JSON.parse(params) as unknown[];
    const plan = await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL enable_seqscan = off");
      return tx.$queryRawUnsafe<{ "QUERY PLAN": [{ Plan: PlanNode }] }[]>(
        `EXPLAIN (FORMAT JSON) ${query}`,
        ...values,
      );
    });
    const tables = seqScans(plan[0]!["QUERY PLAN"][0].Plan);
    if (tables.length > 0) findings.push({ query, tables: [...new Set(tables)] });
  }
  return findings;
}

// --- Main ----------------------------------------------------------------------------------------

const fmt = (ms: number) => ms.toFixed(1).padStart(7);

async function main() {
  const list = await endpoints();
  const unlisted = assertAllReadRoutesListed(list);
  const readUnlisted = [];
  for (const route of unlisted) {
    const exports = await import(pathToFileURL(path.join(API_DIR, route, "route.ts")).href);
    if (typeof exports.GET === "function") readUnlisted.push(route);
  }
  if (readUnlisted.length > 0) {
    throw new Error(`Lese-Endpunkte fehlen in scripts/bench.ts: ${readUnlisted.join(", ")}`);
  }

  const { call } = baseUrl ? await overHttp(baseUrl) : await inProcess();
  console.log(
    `${baseUrl ? `HTTP gegen ${baseUrl}` : "Im Prozess"}, ${WARMUP} zum Aufwärmen, ${RUNS} gemessen, Grenze p95 < ${LIMIT_MS} ms\n`,
  );
  const extra = baseUrl ? "" : "  Abfragen  DB-Zeit";
  console.log(`${"Endpunkt".padEnd(62)}     min  median     p95     max${extra}`);

  recording = !baseUrl;
  const results: Result[] = [];
  for (const endpoint of list) {
    const result = await measure(call, endpoint);
    results.push(result);
    const flag = result.p95 >= LIMIT_MS ? "  ZU LANGSAM" : "";
    console.log(
      `${result.url.slice(0, 62).padEnd(62)} ${fmt(result.min)} ${fmt(result.median)} ${fmt(result.p95)} ${fmt(result.max)}${baseUrl ? "" : `${result.queries.toFixed(0).padStart(10)} ${fmt(result.dbMs)}`}${flag}`,
    );
  }
  recording = false;

  const slow = results.filter((result) => result.p95 >= LIMIT_MS);
  let unindexed: { query: string; tables: string[] }[] = [];
  if (!baseUrl) {
    unindexed = await explainAll();
    console.log(`\nEXPLAIN: ${queries.size} verschiedene Abfragen geprüft.`);
    for (const { query, tables } of unindexed) {
      console.log(
        `  Ohne Index auf ${tables.join(", ")}: ${query.replace(/\s+/g, " ").slice(0, 240)}`,
      );
    }
    if (unindexed.length === 0) console.log("  Jede Abfrage kann einen Index nutzen.");
  }

  console.log(
    `\n${slow.length === 0 ? "Alle" : `${results.length - slow.length} von ${results.length}`} Endpunkte mit p95 unter ${LIMIT_MS} ms.`,
  );
  if (slow.length > 0 || unindexed.length > 0) process.exitCode = 1;
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
