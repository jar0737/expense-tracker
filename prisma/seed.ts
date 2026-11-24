import "dotenv/config";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type { Frequency, TransactionType } from "../src/generated/prisma/client";
import { addMonths, atBerlinTime, daysInMonth, monthOf } from "../src/lib/dates";
import { auth } from "../src/server/auth/auth";
import sharp from "sharp";
import { prisma } from "../src/server/db";
import { deleteObject, putObject } from "../src/server/storage/s3";

export const DEMO_EMAIL = "demo@expenses.local";
export const DEMO_PASSWORD = "Demo-Passwort-2026";

const FIRST_MONTH = "2025-11";
const CURRENT_MONTH = "2026-10";
const RANDOM_SEED = 20261012;

const INCOME_COLOR = "#7AA8FF";

const EXPENSE_CATEGORIES = [
  { name: "Wohnen", color: "#3987E5", budgetCents: 95000 },
  { name: "Lebensmittel", color: "#D95926", budgetCents: 42000 },
  { name: "Mobilität", color: "#199E70", budgetCents: 18000 },
  { name: "Freizeit", color: "#C98500", budgetCents: 20000 },
  { name: "Abos & Verträge", color: "#D55181", budgetCents: 11000 },
  { name: "Gesundheit", color: "#008300", budgetCents: 8000 },
  { name: "Sonstiges", color: "#9085E9", budgetCents: 16000 },
];
const INCOME_CATEGORIES = ["Gehalt", "Nebenjob", "Sonstige Einnahme"];

const BUDGET_TOTAL_CENTS = EXPENSE_CATEGORIES.reduce((sum, c) => sum + c.budgetCents, 0);

type RuleSeed = {
  description: string;
  category: string;
  type: TransactionType;
  amountCents: number;
  day: number;
};

const MONTHLY_RULES: RuleSeed[] = [
  { description: "Gehalt", category: "Gehalt", type: "INCOME", amountCents: 325000, day: 1 },
  { description: "Miete", category: "Wohnen", type: "EXPENSE", amountCents: 95000, day: 1 },
  {
    description: "Deutschlandticket",
    category: "Mobilität",
    type: "EXPENSE",
    amountCents: 5800,
    day: 1,
  },
  {
    description: "Handyvertrag",
    category: "Abos & Verträge",
    type: "EXPENSE",
    amountCents: 2499,
    day: 1,
  },
  {
    description: "Spotify",
    category: "Abos & Verträge",
    type: "EXPENSE",
    amountCents: 1099,
    day: 1,
  },
  {
    description: "Haftpflichtversicherung",
    category: "Abos & Verträge",
    type: "EXPENSE",
    amountCents: 4500,
    day: 1,
  },
  {
    description: "Fitnessstudio",
    category: "Freizeit",
    type: "EXPENSE",
    amountCents: 3490,
    day: 3,
  },
  {
    description: "Netflix",
    category: "Abos & Verträge",
    type: "EXPENSE",
    amountCents: 1399,
    day: 5,
  },
];

// Yearly, so it adds to July's fixed costs only. See DECISIONS.md (daily pace of 24,60 €).
const CAR_INSURANCE_CENTS = 24879;
const CAR_INSURANCE_DAY = "2026-07-15";

/**
 * Category totals per closed month, fixed costs included. The total comes from SPEC 4 and groceries
 * take whatever is left, so the month always adds up exactly. See DECISIONS.md for the pattern.
 */
const MONTH_PLAN: Record<
  string,
  { total: number; freizeit: number; sonstiges: number; mobilitaet: number; gesundheit: number }
> = {
  "2025-11": {
    total: 190200,
    freizeit: 18000,
    sonstiges: 9000,
    mobilitaet: 16500,
    gesundheit: 4000,
  },
  "2025-12": {
    total: 226400,
    freizeit: 23000,
    sonstiges: 24000,
    mobilitaet: 17000,
    gesundheit: 3500,
  },
  "2026-01": {
    total: 185600,
    freizeit: 15000,
    sonstiges: 7000,
    mobilitaet: 16000,
    gesundheit: 6000,
  },
  "2026-02": {
    total: 181100,
    freizeit: 16000,
    sonstiges: 6000,
    mobilitaet: 16000,
    gesundheit: 3000,
  },
  "2026-03": {
    total: 194800,
    freizeit: 19000,
    sonstiges: 9500,
    mobilitaet: 17000,
    gesundheit: 5000,
  },
  "2026-04": {
    total: 200300,
    freizeit: 23200,
    sonstiges: 7800,
    mobilitaet: 17200,
    gesundheit: 3000,
  },
  "2026-05": {
    total: 193400,
    freizeit: 18400,
    sonstiges: 8320,
    mobilitaet: 16800,
    gesundheit: 4500,
  },
  "2026-06": {
    total: 201800,
    freizeit: 23600,
    sonstiges: 7030,
    mobilitaet: 17800,
    gesundheit: 4500,
  },
  "2026-07": {
    total: 218700,
    freizeit: 19800,
    sonstiges: 8200,
    mobilitaet: 42679,
    gesundheit: 3500,
  },
  "2026-08": {
    total: 195100,
    freizeit: 19400,
    sonstiges: 13000,
    mobilitaet: 17600,
    gesundheit: 5800,
  },
  "2026-09": {
    total: 178760,
    freizeit: 22892,
    sonstiges: 8450,
    mobilitaet: 17000,
    gesundheit: 4000,
  },
};

const EXTRA_INCOME: Record<string, { description: string; category: string; cents: number }> = {
  "2026-01": { description: "Verkauf Fahrrad", category: "Sonstige Einnahme", cents: 23000 },
  "2026-04": { description: "Steuererstattung", category: "Sonstige Einnahme", cents: 26000 },
  "2026-06": { description: "Nebenjob Juni", category: "Nebenjob", cents: 17000 },
  "2026-07": { description: "Nebenjob Juli", category: "Nebenjob", cents: 42000 },
  "2026-09": { description: "Nebenjob September", category: "Nebenjob", cents: 42000 },
};

const VARIABLE_PURPOSES: Record<string, { merchants: string[]; averageCents: number }> = {
  Lebensmittel: {
    merchants: ["REWE", "Edeka", "Aldi Süd", "Lidl", "Bäckerei", "Wochenmarkt"],
    averageCents: 4500,
  },
  Mobilität: {
    merchants: ["Aral Tankstelle", "Shell Tankstelle", "Parkhaus Innenstadt"],
    averageCents: 3500,
  },
  Freizeit: {
    merchants: ["Kino", "Restaurant", "Buchhandlung", "Konzertkarten", "Café"],
    averageCents: 3500,
  },
  Gesundheit: { merchants: ["Apotheke", "Zahnarzt", "Optiker"], averageCents: 2500 },
  Sonstiges: { merchants: ["Drogerie", "Geschenk", "Baumarkt", "Kleidung"], averageCents: 3000 },
};

/** The non-recurring October bookings, exactly as in the mockup. Times matter for the anomaly check. */
const OCTOBER_BOOKINGS: {
  day: string;
  hour: number;
  description: string;
  category: string;
  cents: number;
  type?: TransactionType;
  receipt?: string;
}[] = [
  {
    day: "2026-10-02",
    hour: 17,
    description: "Buchhandlung",
    category: "Freizeit",
    cents: 4960,
    receipt: "beleg_buchhandlung_02-10.jpg",
  },
  {
    day: "2026-10-03",
    hour: 10,
    description: "Wochenmarkt",
    category: "Lebensmittel",
    cents: 3240,
  },
  { day: "2026-10-04", hour: 11, description: "Lidl", category: "Lebensmittel", cents: 5815 },
  {
    day: "2026-10-06",
    hour: 18,
    description: "Edeka",
    category: "Lebensmittel",
    cents: 4785,
    receipt: "beleg_edeka_06-10.jpg",
  },
  {
    day: "2026-10-07",
    hour: 13,
    description: "Parkhaus Innenstadt",
    category: "Mobilität",
    cents: 1350,
  },
  {
    day: "2026-10-07",
    hour: 15,
    description: "Drogerie, Geschenk",
    category: "Sonstiges",
    cents: 3820,
  },
  {
    day: "2026-10-08",
    hour: 9,
    description: "Apotheke",
    category: "Gesundheit",
    cents: 2450,
    receipt: "beleg_apotheke_08-10.jpg",
  },
  { day: "2026-10-09", hour: 8, description: "Bäckerei", category: "Lebensmittel", cents: 1250 },
  { day: "2026-10-09", hour: 19, description: "Konzertkarten", category: "Freizeit", cents: 8900 },
  {
    day: "2026-10-10",
    hour: 12,
    description: "Nebenjob Oktober",
    category: "Nebenjob",
    cents: 42000,
    type: "INCOME",
  },
  {
    day: "2026-10-10",
    hour: 17,
    description: "Aral Tankstelle",
    category: "Mobilität",
    cents: 7140,
    receipt: "beleg_aral_10-10.jpg",
  },
  {
    day: "2026-10-11",
    hour: 14,
    description: "Kino und Abendessen",
    category: "Freizeit",
    cents: 5800,
  },
  { day: "2026-10-11", hour: 18, description: "Aldi Süd", category: "Lebensmittel", cents: 7120 },
  {
    day: "2026-10-12",
    hour: 10,
    description: "REWE Wocheneinkauf",
    category: "Lebensmittel",
    cents: 6430,
    receipt: "beleg_rewe_12-10.jpg",
  },
];

const ANOMALY_BOOKINGS = ["Konzertkarten", "Aral Tankstelle", "Kino und Abendessen", "Aldi Süd"];

const TEMPLATES = [
  { name: "Wocheneinkauf", category: "Lebensmittel", cents: 6500 },
  { name: "Bäckerei", category: "Lebensmittel", cents: 1250 },
  { name: "Tanken", category: "Mobilität", cents: 7000 },
  { name: "Mittagessen", category: "Freizeit", cents: 990 },
];

/** Small deterministic generator (mulberry32), so every seed run yields the same data. */
function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Splits an amount into positive parts that add up to exactly the total. */
function splitCents(total: number, parts: number, random: () => number): number[] {
  const weights = Array.from({ length: parts }, () => 0.6 + random() * 0.8);
  const weightSum = weights.reduce((sum, weight) => sum + weight, 0);
  const amounts = weights.map((weight) => Math.max(1, Math.floor((total * weight) / weightSum)));
  const assigned = amounts.reduce((sum, amount) => sum + amount, 0);
  amounts[amounts.length - 1]! += total - assigned;
  return amounts;
}

function monthsFrom(first: string, last: string): string[] {
  const months: string[] = [];
  for (let month = first; month <= last; month = addMonths(month, 1)) months.push(month);
  return months;
}

function dayOf(month: string, day: number): string {
  return `${month}-${String(day).padStart(2, "0")}`;
}

/** Replaces the demo user and all of their data. Other users stay untouched. */
export async function seedDemoData(): Promise<string> {
  const oldReceipts = await prisma.receipt.findMany({ where: { user: { email: DEMO_EMAIL } } });
  for (const receipt of oldReceipts) await deleteObject(receipt.storageKey);
  await prisma.user.deleteMany({ where: { email: DEMO_EMAIL } });

  // Better Auth's own hasher, but no sign-up call: that would send a mail and add starter categories.
  const { password } = await auth.$context;
  const userId = randomUUID();
  await prisma.user.create({
    data: {
      id: userId,
      name: "Jaro",
      email: DEMO_EMAIL,
      emailVerified: true,
      firstName: "Jaro",
      accounts: {
        create: {
          id: randomUUID(),
          accountId: userId,
          providerId: "credential",
          password: await password.hash(DEMO_PASSWORD),
        },
      },
      settings: { create: {} },
    },
  });

  const categoryIds = new Map<string, string>();
  for (const [index, category] of EXPENSE_CATEGORIES.entries()) {
    const { id } = await prisma.category.create({
      data: {
        userId,
        name: category.name,
        color: category.color,
        kind: "EXPENSE",
        sortOrder: index,
        budgets: {
          create: { effectiveFrom: FIRST_MONTH, amountCents: category.budgetCents },
        },
      },
    });
    categoryIds.set(category.name, id);
  }
  for (const [index, name] of INCOME_CATEGORIES.entries()) {
    const { id } = await prisma.category.create({
      data: { userId, name, color: INCOME_COLOR, kind: "INCOME", sortOrder: index },
    });
    categoryIds.set(name, id);
  }
  const categoryId = (name: string) => categoryIds.get(name)!;

  const months = monthsFrom(FIRST_MONTH, CURRENT_MONTH);
  const closedMonths = months.filter((month) => month !== CURRENT_MONTH);

  const transactions: {
    userId: string;
    type: TransactionType;
    amountCents: number;
    bookedAt: Date;
    month: string;
    description: string;
    categoryId: string;
    recurringRuleId?: string;
  }[] = [];
  const book = (
    type: TransactionType,
    cents: number,
    bookedAt: Date,
    description: string,
    category: string,
    recurringRuleId?: string,
  ) =>
    transactions.push({
      userId,
      type,
      amountCents: cents,
      bookedAt,
      month: monthOf(bookedAt),
      description,
      categoryId: categoryId(category),
      recurringRuleId,
    });

  // Recurring rules and the bookings they have produced so far.
  const nextMonth = addMonths(CURRENT_MONTH, 1);
  for (const rule of MONTHLY_RULES) {
    const frequency: Frequency = "MONTHLY";
    const created = await prisma.recurringRule.create({
      data: {
        userId,
        type: rule.type,
        amountCents: rule.amountCents,
        description: rule.description,
        categoryId: categoryId(rule.category),
        frequency,
        startDate: atBerlinTime(dayOf(FIRST_MONTH, rule.day)),
        nextRunDate: atBerlinTime(dayOf(nextMonth, rule.day)),
      },
    });
    for (const month of months) {
      const bookedAt = atBerlinTime(dayOf(month, rule.day));
      book(rule.type, rule.amountCents, bookedAt, rule.description, rule.category, created.id);
    }
  }
  const carInsurance = await prisma.recurringRule.create({
    data: {
      userId,
      type: "EXPENSE",
      amountCents: CAR_INSURANCE_CENTS,
      description: "Kfz-Versicherung",
      categoryId: categoryId("Mobilität"),
      frequency: "YEARLY",
      startDate: atBerlinTime(CAR_INSURANCE_DAY),
      nextRunDate: atBerlinTime("2027-07-15"),
    },
  });
  book(
    "EXPENSE",
    CAR_INSURANCE_CENTS,
    atBerlinTime(CAR_INSURANCE_DAY),
    "Kfz-Versicherung",
    "Mobilität",
    carInsurance.id,
  );

  // Variable bookings of the closed months, sized to hit the plan exactly.
  const random = createRandom(RANDOM_SEED);
  const fixedCents = (category: string) =>
    MONTHLY_RULES.filter((rule) => rule.category === category).reduce(
      (sum, rule) => sum + rule.amountCents,
      0,
    );
  for (const month of closedMonths) {
    const plan = MONTH_PLAN[month]!;
    const fixedElsewhere = fixedCents("Wohnen") + fixedCents("Abos & Verträge");
    const groceries =
      plan.total -
      fixedElsewhere -
      plan.freizeit -
      plan.sonstiges -
      plan.mobilitaet -
      plan.gesundheit;
    const carInsuranceThisMonth = month === monthOf(atBerlinTime(CAR_INSURANCE_DAY));
    const variable: Record<string, number> = {
      Lebensmittel: groceries,
      Mobilität:
        plan.mobilitaet -
        fixedCents("Mobilität") -
        (carInsuranceThisMonth ? CAR_INSURANCE_CENTS : 0),
      Freizeit: plan.freizeit - fixedCents("Freizeit"),
      Gesundheit: plan.gesundheit,
      Sonstiges: plan.sonstiges,
    };
    for (const [category, cents] of Object.entries(variable)) {
      const { merchants, averageCents } = VARIABLE_PURPOSES[category]!;
      const parts = Math.max(1, Math.round(cents / averageCents));
      for (const amount of splitCents(cents, parts, random)) {
        const day = 1 + Math.floor(random() * daysInMonth(month));
        const hour = 9 + Math.floor(random() * 12);
        const merchant = merchants[Math.floor(random() * merchants.length)]!;
        book("EXPENSE", amount, atBerlinTime(dayOf(month, day), hour), merchant, category);
      }
    }
    const extra = EXTRA_INCOME[month];
    if (extra) {
      book(
        "INCOME",
        extra.cents,
        atBerlinTime(dayOf(month, 15)),
        extra.description,
        extra.category,
      );
    }
  }
  await prisma.transaction.createMany({ data: transactions });

  // October, one by one, because receipts and alerts refer to these bookings.
  const receiptImage = await sharp({
    create: { width: 400, height: 600, channels: 3, background: "#E9EEF8" },
  })
    .jpeg()
    .toBuffer();
  const octoberIds = new Map<string, { id: string; bookedAt: Date }>();
  for (const booking of OCTOBER_BOOKINGS) {
    const bookedAt = atBerlinTime(booking.day, booking.hour);
    const { id } = await prisma.transaction.create({
      data: {
        userId,
        type: booking.type ?? "EXPENSE",
        amountCents: booking.cents,
        bookedAt,
        month: monthOf(bookedAt),
        description: booking.description,
        categoryId: categoryId(booking.category),
      },
    });
    octoberIds.set(booking.description, { id, bookedAt });
    if (booking.receipt) {
      const receiptId = randomUUID();
      const storageKey = `users/${userId}/receipts/${receiptId}`;
      await putObject(storageKey, receiptImage, "image/jpeg");
      await prisma.receipt.create({
        data: {
          id: receiptId,
          userId,
          transactionId: id,
          storageKey,
          fileName: booking.receipt,
          mimeType: "image/jpeg",
          sizeBytes: receiptImage.byteLength,
        },
      });
    }
  }

  await prisma.template.createMany({
    data: TEMPLATES.map((template, index) => ({
      userId,
      name: template.name,
      type: "EXPENSE",
      amountCents: template.cents,
      categoryId: categoryId(template.category),
      description: template.name,
      useCount: TEMPLATES.length - index,
    })),
  });

  await seedGoalsAndCloses(userId, closedMonths, transactions);

  const lastAnomaly = octoberIds.get("Aldi Süd")!;
  await prisma.alert.createMany({
    data: [
      {
        userId,
        kind: "ANOMALY",
        month: CURRENT_MONTH,
        transactionIds: ANOMALY_BOOKINGS.map((name) => octoberIds.get(name)!.id),
        payload: {
          count: 4,
          totalCents: 28960,
          from: "2026-10-09",
          to: "2026-10-11",
          minCents: 5000,
          spanHours: 72,
        },
        createdAt: lastAnomaly.bookedAt,
      },
      {
        userId,
        kind: "BUDGET_EXCEEDED",
        month: CURRENT_MONTH,
        categoryId: categoryId("Freizeit"),
        payload: { spentCents: 23150, budgetCents: 20000, pct: 116, thresholdPct: 80 },
        createdAt: octoberIds.get("Kino und Abendessen")!.bookedAt,
      },
      {
        userId,
        kind: "BUDGET_THRESHOLD",
        month: CURRENT_MONTH,
        categoryId: categoryId("Abos & Verträge"),
        payload: { spentCents: 9497, budgetCents: 11000, pct: 86, thresholdPct: 80 },
        createdAt: atBerlinTime("2026-10-05"),
      },
    ],
  });

  return userId;
}

/** Month closes per SPEC 3.4. Start amounts are chosen so that the goals end at the mockup's values. */
async function seedGoalsAndCloses(
  userId: string,
  closedMonths: string[],
  transactions: { type: TransactionType; amountCents: number; month: string }[],
) {
  const goals = [
    {
      name: "Notgroschen",
      targetCents: 500000,
      targetDate: "2027-06-30",
      sharePct: 70,
      currentCents: 314000,
      startMonth: "2025-11",
    },
    // Starts in January: with all rollovers since November its 30 % alone would exceed 480 €.
    {
      name: "Urlaub Portugal",
      targetCents: 120000,
      targetDate: "2027-05-31",
      sharePct: 30,
      currentCents: 48000,
      startMonth: "2026-01",
    },
  ];
  const goalRows = [];
  for (const goal of goals) {
    goalRows.push({
      ...goal,
      id: (
        await prisma.savingsGoal.create({
          data: {
            userId,
            name: goal.name,
            targetCents: goal.targetCents,
            targetDate: atBerlinTime(goal.targetDate),
            sharePct: goal.sharePct,
            createdAt: atBerlinTime(`${goal.startMonth}-01`),
          },
        })
      ).id,
      receivedCents: 0,
    });
  }

  const sumOf = (month: string, type: TransactionType) =>
    transactions
      .filter((t) => t.month === month && t.type === type)
      .reduce((sum, t) => sum + t.amountCents, 0);

  for (const month of closedMonths) {
    const expenseCents = sumOf(month, "EXPENSE");
    const rolloverCents = Math.max(0, BUDGET_TOTAL_CENTS - expenseCents);
    const close = await prisma.monthClose.create({
      data: {
        userId,
        month,
        budgetCents: BUDGET_TOTAL_CENTS,
        expenseCents,
        incomeCents: sumOf(month, "INCOME"),
        rolloverCents,
        closedAt: atBerlinTime(`${addMonths(month, 1)}-01`, 3, 15),
      },
    });
    if (rolloverCents === 0) continue;

    // The goal with the highest share takes the rounding remainder.
    const active = goalRows.filter((goal) => goal.startMonth <= month);
    const shareSum = active.reduce((sum, goal) => sum + goal.sharePct, 0);
    const parts = active.map((goal) => Math.floor((rolloverCents * goal.sharePct) / shareSum));
    parts[0]! += rolloverCents - parts.reduce((sum, part) => sum + part, 0);

    for (const [index, goal] of active.entries()) {
      goal.receivedCents += parts[index]!;
      await prisma.savingsTransfer.create({
        data: {
          goalId: goal.id,
          monthCloseId: close.id,
          month,
          amountCents: parts[index]!,
          source: "ROLLOVER",
          createdAt: close.closedAt,
        },
      });
    }
  }

  for (const goal of goalRows) {
    await prisma.savingsTransfer.create({
      data: {
        goalId: goal.id,
        month: goal.startMonth,
        amountCents: goal.currentCents - goal.receivedCents,
        source: "START",
        createdAt: atBerlinTime(`${goal.startMonth}-01`),
      },
    });
  }
}

if (path.basename(process.argv[1] ?? "") === "seed.ts") {
  seedDemoData()
    .then(() => console.log("Demodaten angelegt."))
    .catch((error) => {
      console.error(error);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
