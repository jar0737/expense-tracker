import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { POST as cronRoute } from "@/app/api/cron/recurring/route";
import { GET as listRules, POST as createRule } from "@/app/api/recurring/route";
import { DELETE as deleteRule, PATCH as patchRule } from "@/app/api/recurring/[id]/route";
import { POST as applyRoute } from "@/app/api/templates/[id]/apply/route";
import { GET as listTemplates, POST as createTemplate } from "@/app/api/templates/route";
import { DELETE as deleteTemplate, PATCH as patchTemplate } from "@/app/api/templates/[id]/route";
import { berlinDay } from "@/lib/dates";
import { prisma } from "@/server/db";
import { setMailTransport } from "@/server/mail/send";
import { captureMails, createVerifiedSession } from "../../helpers/auth";
import { resetDb } from "../../helpers/db";
import { apiRequest, categoryIdOf, routeParams } from "../../helpers/fixtures";

const NO_PARAMS = routeParams({});

describe("recurring and template endpoints", () => {
  let cookieA: string;
  let cookieB: string;
  let userA: string;
  let userB: string;
  let categoryA: string;
  let categoryB: string;
  let ruleA: string;
  let templateA: string;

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
    await prisma.template.deleteMany();
    const inAMonth = new Date(Date.now() + 30 * 86_400_000);
    ruleA = (
      await prisma.recurringRule.create({
        data: {
          userId: userA,
          categoryId: categoryA,
          type: "EXPENSE",
          amountCents: 1000,
          description: "Abo von A",
          frequency: "MONTHLY",
          startDate: inAMonth,
          nextRunDate: inAMonth,
        },
      })
    ).id;
    templateA = (
      await prisma.template.create({
        data: {
          userId: userA,
          categoryId: categoryA,
          type: "EXPENSE",
          name: "Vorlage von A",
          amountCents: 650,
          description: "Einkauf",
        },
      })
    ).id;
  });

  afterAll(async () => {
    setMailTransport(undefined);
    await resetDb();
    await prisma.$disconnect();
  });

  describe("without a session", () => {
    const id = routeParams({ id: "x" });
    it.each([
      ["GET /recurring", () => listRules(apiRequest("/api/recurring"), NO_PARAMS)],
      [
        "POST /recurring",
        () => createRule(apiRequest("/api/recurring", { method: "POST", body: {} }), NO_PARAMS),
      ],
      [
        "PATCH /recurring/:id",
        () => patchRule(apiRequest("/api/recurring/x", { method: "PATCH", body: {} }), id),
      ],
      [
        "DELETE /recurring/:id",
        () => deleteRule(apiRequest("/api/recurring/x", { method: "DELETE" }), id),
      ],
      ["GET /templates", () => listTemplates(apiRequest("/api/templates"), NO_PARAMS)],
      [
        "POST /templates",
        () => createTemplate(apiRequest("/api/templates", { method: "POST", body: {} }), NO_PARAMS),
      ],
      [
        "PATCH /templates/:id",
        () => patchTemplate(apiRequest("/api/templates/x", { method: "PATCH", body: {} }), id),
      ],
      [
        "DELETE /templates/:id",
        () => deleteTemplate(apiRequest("/api/templates/x", { method: "DELETE" }), id),
      ],
      [
        "POST /templates/:id/apply",
        () => applyRoute(apiRequest("/api/templates/x/apply", { method: "POST" }), id),
      ],
    ])("%s answers 401", async (_name, call) => {
      expect((await call()).status).toBe(401);
    });
  });

  describe("cron", () => {
    const call = (authorization?: string) =>
      cronRoute(
        new Request("http://localhost:3000/api/cron/recurring", {
          method: "POST",
          headers: authorization ? { authorization } : {},
        }),
      );

    it.each([
      ["no token", undefined],
      ["a wrong token", "Bearer falsch"],
      ["the raw secret without Bearer", "falsch"],
    ])("answers 401 with %s", async (_name, authorization) => {
      const response = await call(authorization);
      expect(response.status).toBe(401);
      expect((await response.json()).error.code).toBe("UNAUTHENTICATED");
    });

    it("runs with the right token", async () => {
      const response = await call(`Bearer ${process.env.CRON_SECRET}`);
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ created: 0 });
    });

    it("creates no duplicates when called twice in parallel", async () => {
      const past = new Date(Date.now() - 86_400_000);
      await prisma.recurringRule.update({
        where: { id: ruleA },
        data: { startDate: past, nextRunDate: past },
      });
      const token = `Bearer ${process.env.CRON_SECRET}`;
      const responses = await Promise.all([call(token), call(token)]);
      const created = await Promise.all(responses.map((response) => response.json()));
      expect(created[0].created + created[1].created).toBe(1);
      expect(await prisma.transaction.count()).toBe(1);
    });
  });

  describe("tenant separation of rules", () => {
    it("GET shows no foreign rules", async () => {
      const response = await listRules(
        apiRequest("/api/recurring", { cookie: cookieB }),
        NO_PARAMS,
      );
      expect((await response.json()).items).toEqual([]);
    });

    it("POST refuses a foreign category with 404", async () => {
      const response = await createRule(
        apiRequest("/api/recurring", {
          method: "POST",
          cookie: cookieB,
          body: {
            type: "EXPENSE",
            amountCents: 100,
            description: "X",
            categoryId: categoryA,
            frequency: "MONTHLY",
            startDate: "2026-11-01",
          },
        }),
        NO_PARAMS,
      );
      expect(response.status).toBe(404);
      expect(await prisma.recurringRule.count({ where: { userId: userB } })).toBe(0);
    });

    it("PATCH answers 404 for a foreign rule and changes nothing", async () => {
      const response = await patchRule(
        apiRequest(`/api/recurring/${ruleA}`, {
          method: "PATCH",
          cookie: cookieB,
          body: { amountCents: 1 },
        }),
        routeParams({ id: ruleA }),
      );
      expect(response.status).toBe(404);
      const rule = await prisma.recurringRule.findUniqueOrThrow({ where: { id: ruleA } });
      expect(rule.amountCents).toBe(1000);
    });

    it("DELETE answers 404 for a foreign rule and keeps it", async () => {
      const response = await deleteRule(
        apiRequest(`/api/recurring/${ruleA}`, { method: "DELETE", cookie: cookieB }),
        routeParams({ id: ruleA }),
      );
      expect(response.status).toBe(404);
      expect(await prisma.recurringRule.count({ where: { id: ruleA } })).toBe(1);
    });
  });

  describe("tenant separation of templates", () => {
    it("GET shows no foreign templates", async () => {
      const response = await listTemplates(
        apiRequest("/api/templates", { cookie: cookieB }),
        NO_PARAMS,
      );
      expect((await response.json()).items).toEqual([]);
    });

    it("POST refuses a foreign category with 404", async () => {
      const response = await createTemplate(
        apiRequest("/api/templates", {
          method: "POST",
          cookie: cookieB,
          body: { name: "X", type: "EXPENSE", amountCents: 100, categoryId: categoryA },
        }),
        NO_PARAMS,
      );
      expect(response.status).toBe(404);
    });

    it("PATCH answers 404 for a foreign template", async () => {
      const response = await patchTemplate(
        apiRequest(`/api/templates/${templateA}`, {
          method: "PATCH",
          cookie: cookieB,
          body: { name: "Gekapert" },
        }),
        routeParams({ id: templateA }),
      );
      expect(response.status).toBe(404);
    });

    it("DELETE answers 404 for a foreign template and keeps it", async () => {
      const response = await deleteTemplate(
        apiRequest(`/api/templates/${templateA}`, { method: "DELETE", cookie: cookieB }),
        routeParams({ id: templateA }),
      );
      expect(response.status).toBe(404);
      expect(await prisma.template.count({ where: { id: templateA } })).toBe(1);
    });

    it("apply answers 404 for a foreign template and books nothing", async () => {
      const response = await applyRoute(
        apiRequest(`/api/templates/${templateA}/apply`, { method: "POST", cookie: cookieB }),
        routeParams({ id: templateA }),
      );
      expect(response.status).toBe(404);
      expect(await prisma.transaction.count()).toBe(0);
      const template = await prisma.template.findUniqueOrThrow({ where: { id: templateA } });
      expect(template.useCount).toBe(0);
    });
  });

  describe("templates", () => {
    const apply = (body?: unknown) =>
      applyRoute(
        apiRequest(`/api/templates/${templateA}/apply`, {
          method: "POST",
          cookie: cookieA,
          body,
        }),
        routeParams({ id: templateA }),
      );

    it("apply books with today's date and raises useCount", async () => {
      const response = await apply();
      expect(response.status).toBe(201);
      const { transaction, budgetImpact } = await response.json();
      expect(transaction).toMatchObject({
        amountCents: 650,
        description: "Einkauf",
        date: berlinDay(new Date()),
      });
      expect(budgetImpact.categoryId).toBe(categoryA);

      const template = await prisma.template.findUniqueOrThrow({ where: { id: templateA } });
      expect(template.useCount).toBe(1);
    });

    it("apply takes a different amount and refuses an invalid one", async () => {
      const response = await apply({ amountCents: 999 });
      expect((await response.json()).transaction.amountCents).toBe(999);
      expect((await apply({ amountCents: 0 })).status).toBe(400);
    });

    it("lists by use, most used first", async () => {
      const second = await prisma.template.create({
        data: {
          userId: userA,
          categoryId: categoryA,
          type: "EXPENSE",
          name: "Oft",
          amountCents: 100,
          description: "Oft",
          useCount: 5,
        },
      });
      const response = await listTemplates(
        apiRequest("/api/templates", { cookie: cookieA }),
        NO_PARAMS,
      );
      const { items } = await response.json();
      expect(items[0].id).toBe(second.id);
      expect(items[0].category.name).toBe("Freizeit");
      expect(items[0]).not.toHaveProperty("userId");
    });

    it("creates, changes and deletes a template", async () => {
      const created = await createTemplate(
        apiRequest("/api/templates", {
          method: "POST",
          cookie: cookieB,
          body: { name: "Tanken", type: "EXPENSE", amountCents: 7000, categoryId: categoryB },
        }),
        NO_PARAMS,
      );
      expect(created.status).toBe(201);
      const { id, description } = await created.json();
      expect(description).toBe("Tanken");

      const patched = await patchTemplate(
        apiRequest(`/api/templates/${id}`, {
          method: "PATCH",
          cookie: cookieB,
          body: { amountCents: 8000 },
        }),
        routeParams({ id }),
      );
      expect((await patched.json()).amountCents).toBe(8000);

      const deleted = await deleteTemplate(
        apiRequest(`/api/templates/${id}`, { method: "DELETE", cookie: cookieB }),
        routeParams({ id }),
      );
      expect(deleted.status).toBe(204);
    });
  });
});
