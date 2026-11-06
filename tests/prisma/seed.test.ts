import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addMonths } from "@/lib/dates";
import { prisma } from "@/server/db";
import { budgetForMonth, categoryStatus, utilizationPct } from "@/server/domain/budget";
import { getReceiptUrl } from "@/server/services/receipts";
import { DEMO_EMAIL, seedDemoData } from "../../prisma/seed";
import { resetDb } from "../helpers/db";

const EXPECTED_EXPENSES: Record<string, number> = {
  "2025-11": 190200,
  "2025-12": 226400,
  "2026-01": 185600,
  "2026-02": 181100,
  "2026-03": 194800,
  "2026-04": 200300,
  "2026-05": 193400,
  "2026-06": 201800,
  "2026-07": 218700,
  "2026-08": 195100,
  "2026-09": 178760,
  "2026-10": 176847,
};

let userId: string;

async function monthSum(month: string, type: "EXPENSE" | "INCOME") {
  const result = await prisma.transaction.aggregate({
    where: { userId, month, type },
    _sum: { amountCents: true },
  });
  return result._sum.amountCents ?? 0;
}

async function categorySum(month: string, name: string) {
  const result = await prisma.transaction.aggregate({
    where: { userId, month, type: "EXPENSE", category: { name } },
    _sum: { amountCents: true },
  });
  return result._sum.amountCents ?? 0;
}

async function goalBalance(name: string) {
  const result = await prisma.savingsTransfer.aggregate({
    where: { goal: { userId, name } },
    _sum: { amountCents: true },
  });
  return result._sum.amountCents;
}

describe("seed", () => {
  beforeAll(async () => {
    await resetDb();
    userId = await seedDemoData();
  }, 60_000);

  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  it("creates a verified demo user with a hashed password", async () => {
    const user = await prisma.user.findUniqueOrThrow({
      where: { email: DEMO_EMAIL },
      include: { accounts: true, settings: true },
    });
    expect(user.emailVerified).toBe(true);
    expect(user.settings?.warnThresholdPct).toBe(80);
    const password = user.accounts[0]?.password;
    expect(password).toBeTruthy();
    expect(password).not.toContain("Demo-Passwort");
  });

  it("has the October totals and the 22 bookings from the mockup", async () => {
    expect(await monthSum("2026-10", "EXPENSE")).toBe(176847);
    expect(await monthSum("2026-10", "INCOME")).toBe(367000);
    expect(await prisma.transaction.count({ where: { userId, month: "2026-10" } })).toBe(22);
  });

  it("hits every monthly expense total from the spec exactly", async () => {
    for (const [month, expected] of Object.entries(EXPECTED_EXPENSES)) {
      expect(await monthSum(month, "EXPENSE"), month).toBe(expected);
    }
  });

  it("has the goal balances from the mockup and no negative start amount", async () => {
    expect(await goalBalance("Notgroschen")).toBe(314000);
    expect(await goalBalance("Urlaub Portugal")).toBe(48000);
    const negative = await prisma.savingsTransfer.count({ where: { amountCents: { lt: 0 } } });
    expect(negative).toBe(0);
  });

  it("closes all earlier months, with September split as in the mockup", async () => {
    expect(await prisma.monthClose.count({ where: { userId } })).toBe(11);
    expect(await prisma.monthClose.count({ where: { userId, month: "2026-10" } })).toBe(0);

    const september = await prisma.monthClose.findUniqueOrThrow({
      where: { userId_month: { userId, month: "2026-09" } },
      include: { transfers: { include: { goal: true } } },
    });
    expect(september.rolloverCents).toBe(31240);
    const parts = Object.fromEntries(september.transfers.map((t) => [t.goal.name, t.amountCents]));
    expect(parts).toEqual({ Notgroschen: 21868, "Urlaub Portugal": 9372 });

    const july = await prisma.monthClose.findUniqueOrThrow({
      where: { userId_month: { userId, month: "2026-07" } },
      include: { transfers: true },
    });
    expect(july.rolloverCents).toBe(0);
    expect(july.transfers).toHaveLength(0);
  });

  describe("numbers later steps rely on", () => {
    it("gives the October category status from step 04", async () => {
      const budgets = await prisma.categoryBudget.findMany({
        where: { category: { userId } },
        include: { category: true },
      });
      const forMonth = budgetForMonth(budgets, "2026-10");
      const budgetOf = (name: string) =>
        forMonth.get(budgets.find((b) => b.category.name === name)!.categoryId)!;

      const freizeit = await categorySum("2026-10", "Freizeit");
      expect(freizeit).toBe(23150);
      expect(utilizationPct(freizeit, budgetOf("Freizeit"))).toBe(116);
      expect(categoryStatus(freizeit, budgetOf("Freizeit"), 80)).toBe("OVER");

      const abos = await categorySum("2026-10", "Abos & Verträge");
      expect(utilizationPct(abos, budgetOf("Abos & Verträge"))).toBe(86);
      expect(categoryStatus(abos, budgetOf("Abos & Verträge"), 80)).toBe("WARN");
    });

    it("has a first-day expense of 1.088,98 € for the burn chart", async () => {
      const firstDay = await prisma.transaction.aggregate({
        where: {
          userId,
          type: "EXPENSE",
          bookedAt: {
            gte: new Date("2026-09-30T22:00:00Z"),
            lt: new Date("2026-10-01T22:00:00Z"),
          },
        },
        _sum: { amountCents: true },
      });
      expect(firstDay._sum.amountCents).toBe(108898);
    });

    it("gives a variable daily pace of 24,60 € over July to September", async () => {
      const variable = await prisma.transaction.aggregate({
        where: {
          userId,
          type: "EXPENSE",
          recurringRuleId: null,
          month: { in: ["2026-07", "2026-08", "2026-09"] },
        },
        _sum: { amountCents: true },
      });
      expect(Math.round(variable._sum.amountCents! / 92)).toBe(2460);
    });

    it("changes Freizeit by +18 % and Sonstiges by -35 % from August to September", async () => {
      const change = async (name: string) => {
        const august = await categorySum("2026-08", name);
        const september = await categorySum("2026-09", name);
        return Math.round(((september - august) / august) * 100);
      };
      expect(await change("Freizeit")).toBe(18);
      expect(await change("Sonstiges")).toBe(-35);
    });

    it("has Freizeit over budget in exactly 3 of the last 6 closed months", async () => {
      const over = [];
      for (let i = 0; i < 6; i++) {
        const month = addMonths("2026-04", i);
        if ((await categorySum(month, "Freizeit")) > 20000) over.push(month);
      }
      expect(over).toHaveLength(3);
    });

    it("has Sonstiges at about 55 % and Lebensmittel over budget at most twice", async () => {
      let sonstiges = 0;
      let groceriesOver = 0;
      for (let i = 0; i < 6; i++) {
        const month = addMonths("2026-04", i);
        sonstiges += await categorySum(month, "Sonstiges");
        if ((await categorySum(month, "Lebensmittel")) > 42000) groceriesOver++;
      }
      expect(utilizationPct(sonstiges / 6, 16000)).toBe(55);
      expect(groceriesOver).toBeLessThan(3);
    });

    it("schedules exactly six recurring bookings for 01.11.2026", async () => {
      const due = await prisma.recurringRule.count({
        where: { userId, nextRunDate: new Date("2026-11-01T11:00:00Z") },
      });
      expect(due).toBe(6);
    });

    it("has the three open alerts, the anomaly with 28.960 cents across four bookings", async () => {
      const alerts = await prisma.alert.findMany({ where: { userId, acknowledgedAt: null } });
      expect(alerts.map((a) => a.kind).sort()).toEqual([
        "ANOMALY",
        "BUDGET_EXCEEDED",
        "BUDGET_THRESHOLD",
      ]);
      const anomaly = alerts.find((a) => a.kind === "ANOMALY")!;
      const bookings = await prisma.transaction.findMany({
        where: { id: { in: anomaly.transactionIds } },
      });
      expect(bookings).toHaveLength(4);
      expect(bookings.reduce((sum, b) => sum + b.amountCents, 0)).toBe(28960);
    });
  });

  it("has a real file behind every receipt and removes it on the next run", async () => {
    const receipts = await prisma.receipt.findMany({ where: { userId } });
    expect(receipts).toHaveLength(5);
    const url = (await getReceiptUrl(userId, receipts[0]!.id)).url;
    expect((await fetch(url)).headers.get("content-type")).toBe("image/jpeg");

    userId = await seedDemoData();
    expect((await fetch(url)).status).toBe(404);
  }, 60_000);

  it("yields identical data when it runs a second time", async () => {
    const snapshot = async () => {
      const rows = await prisma.transaction.findMany({
        where: { userId },
        select: { bookedAt: true, amountCents: true, description: true, type: true },
        orderBy: [{ bookedAt: "asc" }, { description: "asc" }, { amountCents: "asc" }],
      });
      return rows;
    };
    const before = await snapshot();
    userId = await seedDemoData();
    expect(await snapshot()).toEqual(before);
    expect(await prisma.user.count({ where: { email: DEMO_EMAIL } })).toBe(1);
  }, 60_000);

  it("leaves no rows behind when the user is deleted, but blocks deleting a used category", async () => {
    const used = await prisma.category.findFirstOrThrow({ where: { userId, name: "Freizeit" } });
    await expect(prisma.category.delete({ where: { id: used.id } })).rejects.toThrow();

    await prisma.user.delete({ where: { id: userId } });
    expect(await prisma.transaction.count({ where: { userId } })).toBe(0);
    expect(await prisma.category.count({ where: { userId } })).toBe(0);
    expect(await prisma.savingsTransfer.count()).toBe(0);
    expect(await prisma.alert.count({ where: { userId } })).toBe(0);
    expect(await prisma.receipt.count({ where: { userId } })).toBe(0);
  });
});
