import { addMonths, berlinDay, germanDay, germanMonth, monthOf, monthsUpTo } from "@/lib/dates";
import { prisma } from "@/server/db";
import type { CategoryStatus } from "@/server/domain/budget";
import { csvAmount, toCsv, type CsvCell, type CsvSection } from "@/server/domain/csv";
import { renderFinanceReport } from "@/server/pdf/finance-report";
import { getMonthSeries } from "./analytics";
import { getBudgetMonth } from "./budgets";
import { FORECAST_DISCLAIMER, getForecast } from "./forecast";
import { listGoals } from "./goals";
import { listTransactionsOf } from "./transactions";
import { currentTime } from "@/lib/clock";

const EXPORT_MONTHS = 12;

export type ExportOptions = {
  format: "pdf" | "csv";
  include: {
    forecastMonths: number | null;
    budgets: boolean;
    transactions: boolean;
    goals: boolean;
  };
};

const STATUS_LABELS: Record<CategoryStatus, string> = {
  OK: "im Rahmen",
  WARN: "Warnschwelle erreicht",
  FULL: "ausgeschöpft",
  OVER: "überschritten",
};

async function displayName(userId: string): Promise<string> {
  const { name, firstName, lastName } = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: { name: true, firstName: true, lastName: true },
  });
  return [firstName, lastName].filter(Boolean).join(" ") || name;
}

/** Everything the file shows, taken from the services without any figures of its own. */
async function collect(userId: string, include: ExportOptions["include"], now: Date) {
  const currentMonth = monthOf(now);
  const months = monthsUpTo(addMonths(currentMonth, -1), EXPORT_MONTHS);
  const [name, series, budgets, forecast, goals, transactions] = await Promise.all([
    displayName(userId),
    getMonthSeries(userId, EXPORT_MONTHS + 1, now),
    include.budgets ? getBudgetMonth(userId, currentMonth) : null,
    include.forecastMonths ? getForecast(userId, include.forecastMonths, now) : null,
    include.goals ? listGoals(userId, now) : null,
    include.transactions ? listTransactionsOf(userId, months) : null,
  ]);
  const byMonth = new Map(series.months.map((entry) => [entry.month, entry]));
  return {
    name,
    createdOn: germanDay(berlinDay(now)),
    period: `${germanMonth(months[0]!)} bis ${germanMonth(months.at(-1)!)}`,
    months: months.map((month) => {
      const entry = byMonth.get(month);
      return { label: germanMonth(month), data: entry?.hasData ? entry : null };
    }),
    budgets: budgets && {
      label: germanMonth(currentMonth),
      categories: budgets.categories.map((category) => ({
        ...category,
        statusLabel: STATUS_LABELS[category.status],
      })),
    },
    forecast: forecast?.months.map((entry) => ({ ...entry, label: germanMonth(entry.month) })),
    goals: goals?.items.map((goal) => ({ ...goal, targetDate: germanDay(goal.targetDate) })),
    transactions: transactions?.map((transaction) => ({
      date: germanDay(transaction.date),
      description: transaction.description,
      category: transaction.category.name,
      note: transaction.note,
      signedCents:
        transaction.type === "EXPENSE" ? -transaction.amountCents : transaction.amountCents,
    })),
  };
}

export type ExportData = Awaited<ReturnType<typeof collect>>;

function csvSections(data: ExportData): CsvSection[] {
  const sections: CsvSection[] = [
    {
      title: "Monatsübersicht",
      header: [
        "Monat",
        "Einnahmen in €",
        "Ausgaben in €",
        "Saldo in €",
        "Budget in €",
        "Übertrag in €",
      ],
      rows: data.months.map(({ label, data: entry }): CsvCell[] =>
        entry
          ? [
              label,
              csvAmount(entry.incomeCents),
              csvAmount(entry.expenseCents),
              csvAmount(entry.balanceCents),
              csvAmount(entry.budgetCents),
              csvAmount(entry.rolloverCents ?? 0),
            ]
          : [label, "keine Daten", null, null, null, null],
      ),
    },
  ];
  if (data.budgets) {
    sections.push({
      title: "Budgets",
      header: ["Kategorie", "Budget in €", "Ausgegeben in €", "Auslastung in %", "Status"],
      rows: data.budgets.categories.map((category) => [
        category.name,
        csvAmount(category.budgetCents),
        csvAmount(category.spentCents),
        { number: String(category.utilizationPct) },
        category.statusLabel,
      ]),
    });
  }
  if (data.forecast) {
    sections.push({
      title: "Prognose",
      header: ["Monat", "Erwartet in €", "Von in €", "Bis in €", "Budget in €", "Hinweis"],
      rows: [
        ...data.forecast.map((entry): CsvCell[] => [
          entry.label,
          csvAmount(entry.expectedCents),
          csvAmount(entry.lowCents),
          csvAmount(entry.highCents),
          csvAmount(entry.budgetCents),
          entry.over ? "über Budget" : "im Budget",
        ]),
        [FORECAST_DISCLAIMER],
      ],
    });
  }
  if (data.goals) {
    sections.push({
      title: "Sparziele",
      header: ["Sparziel", "Stand in €", "Ziel in €", "Erreicht in %", "Zieldatum", "Anteil in %"],
      rows: data.goals.map((goal) => [
        goal.name,
        csvAmount(goal.currentCents),
        csvAmount(goal.targetCents),
        { number: String(goal.pct) },
        goal.targetDate,
        { number: String(goal.sharePct) },
      ]),
    });
  }
  if (data.transactions) {
    sections.push({
      title: "Buchungen",
      header: ["Datum", "Beschreibung", "Kategorie", "Betrag in €", "Notiz"],
      rows: data.transactions.map((transaction) => [
        transaction.date,
        transaction.description,
        transaction.category,
        csvAmount(transaction.signedCents),
        transaction.note,
      ]),
    });
  }
  return sections;
}

export async function createExport(userId: string, options: ExportOptions, now = currentTime()) {
  const data = await collect(userId, options.include, now);
  const fileName = `finanzuebersicht-${monthOf(now)}.${options.format}`;
  if (options.format === "csv") {
    return {
      fileName,
      contentType: "text/csv; charset=utf-8",
      content: new Uint8Array(Buffer.from(toCsv(csvSections(data)), "utf8")),
    };
  }
  return { fileName, contentType: "application/pdf", content: await renderFinanceReport(data) };
}
