import path from "node:path";
import PDFDocument from "pdfkit";
import { formatEUR } from "@/lib/money";
import type { ExportData } from "@/server/services/export";

const FONT_DIR = path.join(process.cwd(), "src/server/pdf/fonts");
const DISCLAIMER = "Hochrechnung aus eigenen Buchungen, keine Finanzberatung.";

const COLORS = {
  text: "#0E1729",
  muted: "#5B6886",
  line: "#D5DCEA",
  accent: "#2F6BFF",
  over: "#C2410C",
};
const PAGE = { width: 595.28, height: 841.89, margin: 50, bottom: 70 };
const CONTENT_WIDTH = PAGE.width - 2 * PAGE.margin;
const CONTENT_END = PAGE.height - PAGE.bottom;

type Doc = PDFKit.PDFDocument;
type Column = { label: string; width: number; align?: "left" | "right" };

/** Starts a new page unless the given height still fits on this one. */
function ensureSpace(doc: Doc, height: number) {
  if (doc.y + height > CONTENT_END) doc.addPage();
}

function heading(doc: Doc, text: string, spaceFor = 80) {
  ensureSpace(doc, spaceFor);
  doc.moveDown(1.4);
  doc.font("Bold").fontSize(13).fillColor(COLORS.text).text(text, PAGE.margin);
  doc.moveDown(0.5);
}

function tableRow(doc: Doc, columns: Column[], cells: string[], font: "Bold" | "Regular") {
  const y = doc.y;
  let x = PAGE.margin;
  doc.font(font).fontSize(9);
  columns.forEach((column, index) => {
    // One line per cell: a long text is cut off, so rows keep their height.
    doc.text(cells[index] ?? "", x, y, {
      width: column.width - 8,
      height: 12,
      align: column.align ?? "left",
      lineBreak: false,
      ellipsis: true,
    });
    x += column.width;
  });
  doc.y = y + 15;
  doc
    .moveTo(PAGE.margin, doc.y - 2)
    .lineTo(PAGE.margin + CONTENT_WIDTH, doc.y - 2)
    .lineWidth(0.5)
    .strokeColor(COLORS.line)
    .stroke();
  doc.y += 2;
}

/** A table that repeats its header on every page it runs over. */
function table(doc: Doc, columns: Column[], rows: string[][]) {
  const header = () => {
    doc.fillColor(COLORS.muted);
    tableRow(
      doc,
      columns,
      columns.map((column) => column.label),
      "Bold",
    );
    doc.fillColor(COLORS.text);
  };
  header();
  for (const row of rows) {
    if (doc.y + 17 > CONTENT_END) {
      doc.addPage();
      header();
    }
    doc.fillColor(COLORS.text);
    tableRow(doc, columns, row, "Regular");
  }
}

/** Expenses per month as columns. The part above the budget has its own colour, and a label. */
function expenseChart(doc: Doc, months: ExportData["months"]) {
  const height = 130;
  ensureSpace(doc, height + 40);
  doc.moveDown(1);
  const top = doc.y;
  const base = top + height;
  const highest = Math.max(
    1,
    ...months.map(({ data }) => Math.max(data?.expenseCents ?? 0, data?.budgetCents ?? 0)),
  );
  const scale = (cents: number) => (cents / highest) * (height - 14);
  const step = CONTENT_WIDTH / months.length;
  const barWidth = step * 0.56;

  months.forEach(({ label, data }, index) => {
    const x = PAGE.margin + step * index + (step - barWidth) / 2;
    if (data) {
      const within = scale(Math.min(data.expenseCents, data.budgetCents || data.expenseCents));
      const total = scale(data.expenseCents);
      doc.rect(x, base - within, barWidth, within).fill(COLORS.accent);
      if (total > within) {
        doc.rect(x, base - total, barWidth, total - within - 1).fill(COLORS.over);
      }
      if (data.budgetCents > 0) {
        const y = base - scale(data.budgetCents);
        doc
          .moveTo(PAGE.margin + step * index, y)
          .lineTo(PAGE.margin + step * (index + 1), y)
          .lineWidth(1)
          .strokeColor(COLORS.text)
          .stroke();
      }
    }
    doc
      .font("Regular")
      .fontSize(7.5)
      .fillColor(COLORS.muted)
      .text(label.slice(0, 3), PAGE.margin + step * index, base + 4, {
        width: step,
        align: "center",
        lineBreak: false,
      });
  });
  doc
    .moveTo(PAGE.margin, base)
    .lineTo(PAGE.margin + CONTENT_WIDTH, base)
    .lineWidth(0.5)
    .strokeColor(COLORS.line)
    .stroke();
  doc.y = base + 18;
  doc
    .fontSize(8)
    .fillColor(COLORS.muted)
    .text(
      "Säulen: Ausgaben pro Monat. Linie: Budget. Orange: über dem Budget.",
      PAGE.margin,
      doc.y,
      { width: CONTENT_WIDTH },
    );
}

function monthTable(doc: Doc, months: ExportData["months"]) {
  const columns: Column[] = [
    { label: "Monat", width: 135 },
    { label: "Einnahmen", width: 90, align: "right" },
    { label: "Ausgaben", width: 90, align: "right" },
    { label: "Saldo", width: 90, align: "right" },
    { label: "Übertrag", width: 90, align: "right" },
  ];
  table(
    doc,
    columns,
    months.map(({ label, data }) =>
      data
        ? [
            label,
            formatEUR(data.incomeCents),
            formatEUR(data.expenseCents),
            formatEUR(data.balanceCents),
            formatEUR(data.rolloverCents ?? 0),
          ]
        : [label, "keine Daten"],
    ),
  );
}

function budgetTable(doc: Doc, budgets: NonNullable<ExportData["budgets"]>) {
  heading(doc, `Budgets im ${budgets.label}`);
  table(
    doc,
    [
      { label: "Kategorie", width: 155 },
      { label: "Budget", width: 85, align: "right" },
      { label: "Ausgegeben", width: 85, align: "right" },
      { label: "Auslastung", width: 65, align: "right" },
      { label: "Status", width: 105 },
    ],
    budgets.categories.map((category) => [
      category.name,
      formatEUR(category.budgetCents),
      formatEUR(category.spentCents),
      `${category.utilizationPct} %`,
      category.statusLabel,
    ]),
  );
}

function forecastTable(doc: Doc, forecast: NonNullable<ExportData["forecast"]>) {
  heading(doc, "Prognose");
  table(
    doc,
    [
      { label: "Monat", width: 125 },
      { label: "Erwartet", width: 80, align: "right" },
      { label: "Spanne", width: 140, align: "right" },
      { label: "Budget", width: 80, align: "right" },
      { label: "Hinweis", width: 70 },
    ],
    forecast.map((entry) => [
      entry.label,
      formatEUR(entry.expectedCents),
      `${formatEUR(entry.lowCents)} bis ${formatEUR(entry.highCents)}`,
      formatEUR(entry.budgetCents),
      entry.over ? "über Budget" : "im Budget",
    ]),
  );
}

function goalTable(doc: Doc, goals: NonNullable<ExportData["goals"]>) {
  heading(doc, "Sparziele");
  table(
    doc,
    [
      { label: "Sparziel", width: 155 },
      { label: "Stand", width: 85, align: "right" },
      { label: "Ziel", width: 85, align: "right" },
      { label: "Erreicht", width: 60, align: "right" },
      { label: "Zieldatum", width: 110, align: "right" },
    ],
    goals.map((goal) => [
      goal.name,
      formatEUR(goal.currentCents),
      formatEUR(goal.targetCents),
      `${goal.pct} %`,
      goal.targetDate,
    ]),
  );
}

function transactionTable(doc: Doc, transactions: NonNullable<ExportData["transactions"]>) {
  heading(doc, "Buchungen");
  table(
    doc,
    [
      { label: "Datum", width: 70 },
      { label: "Beschreibung", width: 205 },
      { label: "Kategorie", width: 130 },
      { label: "Betrag", width: 90, align: "right" },
    ],
    transactions.map((transaction) => [
      transaction.date,
      transaction.description.replace(/\s+/g, " "),
      transaction.category,
      formatEUR(transaction.signedCents),
    ]),
  );
}

function footers(doc: Doc) {
  const { start, count } = doc.bufferedPageRange();
  for (let index = start; index < start + count; index++) {
    doc.switchToPage(index);
    // The footer lies in the bottom margin; without this, writing there would add a page.
    doc.page.margins.bottom = 0;
    const y = PAGE.height - 44;
    doc.font("Regular").fontSize(8).fillColor(COLORS.muted);
    doc.text(DISCLAIMER, PAGE.margin, y, { lineBreak: false });
    doc.text(`Seite ${index - start + 1} von ${count}`, PAGE.margin, y, {
      width: CONTENT_WIDTH,
      align: "right",
      lineBreak: false,
    });
  }
}

/** The finance overview as a printable PDF: white ground, vector chart and embedded fonts. */
export function renderFinanceReport(data: ExportData): Promise<Uint8Array<ArrayBuffer>> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margins: { top: PAGE.margin, left: PAGE.margin, right: PAGE.margin, bottom: PAGE.bottom },
      bufferPages: true,
      lang: "de-DE",
      info: { Title: "Finanzübersicht", Author: data.name },
    });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(new Uint8Array(Buffer.concat(chunks))));
    doc.on("error", reject);

    doc.registerFont("Regular", path.join(FONT_DIR, "Archivo-Regular.ttf"));
    doc.registerFont("Bold", path.join(FONT_DIR, "Archivo-Bold.ttf"));

    doc.rect(PAGE.margin, PAGE.margin, 36, 4).fill(COLORS.accent);
    doc.y = PAGE.margin + 14;
    doc.font("Bold").fontSize(22).fillColor(COLORS.text).text("Finanzübersicht", PAGE.margin);
    doc.font("Regular").fontSize(10).fillColor(COLORS.muted);
    doc.text(data.name);
    doc.text(data.period);
    doc.text(`Erstellt am ${data.createdOn}`);

    heading(doc, "Die letzten 12 abgeschlossenen Monate");
    monthTable(doc, data.months);
    if (data.months.some((month) => month.data)) expenseChart(doc, data.months);
    if (data.budgets) budgetTable(doc, data.budgets);
    if (data.forecast) forecastTable(doc, data.forecast);
    if (data.goals) goalTable(doc, data.goals);
    if (data.transactions) transactionTable(doc, data.transactions);

    footers(doc);
    doc.end();
  });
}
