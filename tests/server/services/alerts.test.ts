import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { atBerlinTime, berlinDay } from "@/lib/dates";
import { prisma } from "@/server/db";
import { setMailTransport } from "@/server/mail/send";
import { acknowledgeAlert, listAlerts } from "@/server/services/alerts";
import { getDashboard } from "@/server/services/dashboard";
import { createRecurringRule } from "@/server/services/recurring";
import {
  createTransaction,
  createTransactionsBulk,
  listTransactions,
  updateTransaction,
} from "@/server/services/transactions";
import { seedDemoData } from "../../../prisma/seed";
import { captureMails, mails } from "../../helpers/auth";
import { resetDb } from "../../helpers/db";
import { addBudget, categoryIdOf, createUser } from "../../helpers/fixtures";

const NOW = atBerlinTime("2026-10-12", 20);

describe("alerts", () => {
  let userId: string;
  let freizeit: string;

  beforeEach(async () => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    await resetDb();
    userId = await createUser();
    freizeit = await categoryIdOf(userId, "Freizeit");
    await addBudget(freizeit, 20000, "2026-01");
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  afterAll(async () => {
    setMailTransport(undefined);
    await resetDb();
    await prisma.$disconnect();
  });

  const spend = (amountCents: number, date = "2026-10-12T10:00:00+02:00", categoryId = freizeit) =>
    createTransaction(userId, {
      type: "EXPENSE",
      amountCents,
      date,
      description: "Testbuchung",
      categoryId,
    });
  const kinds = async (where = {}) =>
    (
      await prisma.alert.findMany({ where: { userId, ...where }, orderBy: { createdAt: "asc" } })
    ).map((alert) => alert.kind);

  describe("budget", () => {
    it("warns when the threshold is reached", async () => {
      expect((await spend(15800)).alerts).toEqual([]);
      const { alerts } = await spend(200);
      expect(alerts).toMatchObject([
        {
          kind: "BUDGET_THRESHOLD",
          month: "2026-10",
          categoryId: freizeit,
          acknowledged: false,
          message: "Freizeit bei 80 %, deine Warnschwelle liegt bei 80 %.",
        },
      ]);
    });

    it("warns when the budget is exceeded", async () => {
      await spend(20000);
      const { alerts } = await spend(3150);
      expect(alerts).toMatchObject([
        {
          kind: "BUDGET_EXCEEDED",
          message: "Freizeit überschritten, 231,50 € von 200 € ausgegeben.",
        },
      ]);
    });

    it("warns only once per kind and month", async () => {
      await spend(17000);
      expect((await spend(100)).alerts).toEqual([]);
      await spend(5000);
      expect((await spend(5000)).alerts).toEqual([]);
      expect(await kinds()).toEqual(["BUDGET_THRESHOLD", "BUDGET_EXCEEDED"]);
    });

    it("does not warn again after the alert was acknowledged", async () => {
      const { alerts } = await spend(17000);
      await acknowledgeAlert(userId, alerts[0]!.id);
      expect((await spend(100)).alerts).toEqual([]);
    });

    it("reports a jump over both limits as exceeded only", async () => {
      expect((await spend(25000)).alerts).toMatchObject([{ kind: "BUDGET_EXCEEDED" }]);
    });

    it("replaces an open threshold alert once the budget is exceeded", async () => {
      await spend(17000);
      await spend(5000);
      expect(await kinds({ acknowledgedAt: null })).toEqual(["BUDGET_EXCEEDED"]);
    });

    it("uses the threshold from the settings", async () => {
      await prisma.userSettings.update({ where: { userId }, data: { warnThresholdPct: 50 } });
      expect((await spend(10000)).alerts).toMatchObject([{ kind: "BUDGET_THRESHOLD" }]);
    });

    it("stays quiet without a budget, for income and for past months", async () => {
      const sonstiges = await categoryIdOf(userId, "Sonstiges");
      expect((await spend(4000, undefined, sonstiges)).alerts).toEqual([]);
      const income = await createTransaction(userId, {
        type: "INCOME",
        amountCents: 900000,
        date: "2026-10-12",
        description: "Gehalt",
        categoryId: await categoryIdOf(userId, "Gehalt"),
      });
      expect(income.alerts).toEqual([]);
      expect((await spend(25000, "2026-09-12")).alerts).toEqual([]);
    });

    it("warns for a recurring booking, but not when fixed costs fill the budget exactly", async () => {
      const wohnen = await categoryIdOf(userId, "Wohnen");
      await addBudget(wohnen, 95000, "2026-01");
      const rule = {
        type: "EXPENSE" as const,
        description: "Regel",
        frequency: "MONTHLY" as const,
        startDate: "2026-10-01",
      };
      await createRecurringRule(userId, { ...rule, amountCents: 95000, categoryId: wohnen }, NOW);
      expect(await kinds()).toEqual([]);
      await createRecurringRule(userId, { ...rule, amountCents: 17000, categoryId: freizeit }, NOW);
      expect(await kinds()).toEqual(["BUDGET_THRESHOLD"]);
    });

    it("warns when a change pushes a booking over the budget", async () => {
      const { transaction } = await spend(1000);
      const { alerts } = await updateTransaction(userId, transaction.id, { amountCents: 21000 });
      expect(alerts).toMatchObject([{ kind: "BUDGET_EXCEEDED" }]);
    });

    it("keeps the alert when the booking is made smaller", async () => {
      const { transaction } = await spend(21000);
      await updateTransaction(userId, transaction.id, { amountCents: 1000 });
      expect(await kinds()).toEqual(["BUDGET_EXCEEDED"]);
    });

    it("creates one alert when two bookings race", async () => {
      await spend(15000);
      await Promise.all([spend(4000), spend(4000), spend(4000)]);
      expect((await kinds()).filter((kind) => kind === "BUDGET_EXCEEDED")).toHaveLength(1);
    });

    it("reports the alerts of a bulk entry once", async () => {
      const item = {
        type: "EXPENSE" as const,
        amountCents: 4500,
        date: "2026-10-12",
        description: "Testbuchung",
        categoryId: freizeit,
      };
      const { alerts } = await createTransactionsBulk(userId, Array(5).fill(item));
      expect(alerts).toMatchObject([{ kind: "BUDGET_EXCEEDED" }]);
    });

    it("keeps the booking when the alerts cannot be written", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      vi.spyOn(prisma.userSettings, "findUniqueOrThrow").mockRejectedValue(new Error("down"));
      expect((await spend(25000)).alerts).toEqual([]);
      expect(await prisma.transaction.count()).toBe(1);
    });
  });

  describe("unusual spending", () => {
    const large = (day: string, hour: number, cents = 6000) =>
      spend(cents, `2026-10-${day}T${String(hour).padStart(2, "0")}:00:00+02:00`);

    beforeEach(async () => {
      await prisma.categoryBudget.deleteMany();
    });

    it("stays quiet when it is switched off", async () => {
      await prisma.userSettings.update({ where: { userId }, data: { anomalyEnabled: false } });
      for (const hour of [1, 2, 3, 4]) await large("12", hour);
      expect(await kinds()).toEqual([]);
    });

    it("finds a window also when bookings are entered out of order", async () => {
      await large("12", 10);
      await large("09", 19);
      await large("11", 14);
      const { alerts } = await large("10", 17);
      expect(alerts).toMatchObject([
        {
          kind: "ANOMALY",
          message: "4 Ausgaben über 50 € innerhalb von 72 Stunden, zusammen 240 €.",
        },
      ]);
    });

    it("leaves recurring bookings out", async () => {
      for (const hour of [1, 2, 3]) await large("12", hour);
      await createRecurringRule(
        userId,
        {
          type: "EXPENSE",
          amountCents: 9000,
          description: "Regel",
          categoryId: freizeit,
          frequency: "MONTHLY",
          startDate: "2026-10-12",
        },
        NOW,
      );
      expect(await kinds()).toEqual([]);
    });

    it("names the longer period once windows were merged", async () => {
      for (const day of ["03", "04", "05", "06", "07", "08"]) await large(day, 10);
      const { items } = await listAlerts(userId, { open: true, limit: 50 });
      expect(items.map((item) => item.message)).toEqual([
        "6 Ausgaben über 50 € innerhalb von 120 Stunden, zusammen 360 €.",
      ]);
    });

    it("starts over after the user confirmed the bookings", async () => {
      for (const hour of [1, 2, 3]) await large("12", hour);
      const { alerts } = await large("12", 4);
      await acknowledgeAlert(userId, alerts[0]!.id);

      for (const hour of [5, 6, 7]) expect((await large("12", hour)).alerts).toEqual([]);
      const again = await large("12", 8);
      expect(again.alerts).toMatchObject([{ kind: "ANOMALY" }]);
      expect(again.alerts[0]!.transactionIds).toHaveLength(4);
    });

    it("flags the bookings of an open alert in the list", async () => {
      for (const hour of [1, 2, 3]) await large("12", hour);
      const { alerts, transaction } = await large("12", 4);
      await spend(100);
      const flags = async () =>
        (await listTransactions(userId, { limit: 50 })).items.map((item) => item.flagged);
      expect(transaction.flagged).toBe(true);
      expect(await flags()).toEqual([false, true, true, true, true]);
      await acknowledgeAlert(userId, alerts[0]!.id);
      expect(await flags()).toEqual([false, false, false, false, false]);
    });

    it("keeps users apart", async () => {
      const other = await createUser();
      for (const hour of [1, 2, 3]) await large("12", hour);
      await createTransaction(other, {
        type: "EXPENSE",
        amountCents: 6000,
        date: "2026-10-12T04:00:00+02:00",
        description: "Testbuchung",
        categoryId: await categoryIdOf(other, "Freizeit"),
      });
      expect(await prisma.alert.count()).toBe(0);
    });
  });

  it("finds exactly the alerts of the mockup when October is replayed", async () => {
    captureMails();
    const demo = await seedDemoData();
    const rows = await prisma.transaction.findMany({
      where: { userId: demo, month: "2026-10", recurringRuleId: null },
      orderBy: { bookedAt: "asc" },
    });
    await prisma.alert.deleteMany();
    await prisma.transaction.deleteMany({ where: { id: { in: rows.map((row) => row.id) } } });

    const anomalies: unknown[] = [];
    for (const row of rows) {
      const { alerts } = await createTransaction(demo, {
        type: row.type,
        amountCents: row.amountCents,
        date: row.bookedAt.toISOString(),
        description: row.description,
        categoryId: row.categoryId,
      });
      for (const alert of alerts) {
        if (alert.kind !== "ANOMALY") continue;
        const ids = alert.transactionIds;
        const total = await prisma.transaction.aggregate({
          where: { id: { in: ids } },
          _sum: { amountCents: true },
        });
        anomalies.push([alert.id, row.description, ids.length, total._sum.amountCents]);
      }
    }

    expect(anomalies).toEqual([
      [expect.any(String), "Aldi Süd", 4, 28960],
      [expect.any(String), "REWE Wocheneinkauf", 5, 35390],
    ]);
    expect((anomalies[0] as string[])[0]).toBe((anomalies[1] as string[])[0]);
    const exceeded = await prisma.alert.findMany({
      where: { userId: demo, kind: "BUDGET_EXCEEDED" },
    });
    expect(exceeded.map((alert) => alert.categoryId)).toEqual([
      await categoryIdOf(demo, "Freizeit"),
    ]);
    expect(mails).toEqual([]);
  }, 60_000);

  it("warns for Abos & Verträge when its recurring bookings are created", async () => {
    const demo = await seedDemoData();
    const abos = await categoryIdOf(demo, "Abos & Verträge");
    await prisma.alert.deleteMany();
    await prisma.transaction.deleteMany({ where: { userId: demo, month: "2026-10" } });
    await prisma.recurringRule.updateMany({
      where: { userId: demo, frequency: "MONTHLY" },
      data: { nextRunDate: atBerlinTime("2026-10-01") },
    });

    await getDashboard(demo, "2026-10", NOW);

    const alerts = await prisma.alert.findMany({ where: { userId: demo } });
    expect(alerts.map((alert) => [alert.kind, alert.categoryId])).toEqual([
      ["BUDGET_THRESHOLD", abos],
    ]);
  }, 60_000);

  it("shows the open alerts of the demo data with messages on the dashboard", async () => {
    const demo = await seedDemoData();
    const { alerts } = await getDashboard(demo, "2026-10", NOW);
    expect(alerts.map((alert) => alert.message)).toEqual([
      "4 Ausgaben über 50 € innerhalb von 72 Stunden, zusammen 289,60 €.",
      "Freizeit überschritten, 231,50 € von 200 € ausgegeben.",
      "Abos & Verträge bei 86 %, deine Warnschwelle liegt bei 80 %.",
    ]);
    const september = await getDashboard(demo, "2026-09", NOW);
    expect(september.alerts.map((alert) => alert.kind)).toEqual(["ANOMALY"]);
    const { items } = await listTransactions(demo, { month: "2026-10", limit: 50 });
    expect(
      items.filter((item) => item.flagged).map((item) => [item.description, item.date]),
    ).toEqual([
      ["Aldi Süd", "2026-10-11"],
      ["Kino und Abendessen", "2026-10-11"],
      ["Aral Tankstelle", "2026-10-10"],
      ["Konzertkarten", berlinDay(atBerlinTime("2026-10-09"))],
    ]);
  }, 60_000);
});
