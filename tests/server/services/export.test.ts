import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { atBerlinTime } from "@/lib/dates";
import { prisma } from "@/server/db";
import { createExport, type ExportOptions } from "@/server/services/export";
import { seedDemoData } from "../../../prisma/seed";
import { resetDb } from "../../helpers/db";
import { addExpense, categoryIdOf, createUser } from "../../helpers/fixtures";
import { pdfPages } from "../../helpers/pdf";

const NOW = atBerlinTime("2026-10-12");
const EVERYTHING: ExportOptions["include"] = {
  forecastMonths: 12,
  budgets: true,
  transactions: true,
  goals: true,
};
const NOTHING: ExportOptions["include"] = {
  forecastMonths: null,
  budgets: false,
  transactions: false,
  goals: false,
};

describe("export", () => {
  let userId: string;

  beforeAll(async () => {
    await resetDb();
    userId = await seedDemoData();
    await addExpense(userId, await categoryIdOf(userId, "Freizeit"), 100, "2026-09-30");
    await prisma.transaction.updateMany({
      where: { userId, description: "Testbuchung" },
      data: { description: "=SUMME(A1)" },
    });
  }, 60_000);

  afterAll(async () => {
    await resetDb();
    await prisma.$disconnect();
  });

  const csv = async (include = EVERYTHING) => {
    const file = await createExport(userId, { format: "csv", include }, NOW);
    return Buffer.from(file.content).toString("utf8");
  };
  const pdf = async (include = EVERYTHING) =>
    pdfPages((await createExport(userId, { format: "pdf", include }, NOW)).content);

  describe("CSV", () => {
    it("is named after the month and typed for spreadsheets", async () => {
      const file = await createExport(userId, { format: "csv", include: NOTHING }, NOW);
      expect(file.fileName).toBe("finanzuebersicht-2026-10.csv");
      expect(file.contentType).toBe("text/csv; charset=utf-8");
    });

    it("has the last 12 closed months, and says where data is missing", async () => {
      const lines = (await csv(NOTHING)).split("\r\n");
      expect(lines.slice(0, 2)).toEqual([
        "﻿Monatsübersicht",
        "Monat;Einnahmen in €;Ausgaben in €;Saldo in €;Budget in €;Übertrag in €",
      ]);
      expect(lines).toHaveLength(15);
      expect(lines[2]).toBe("Oktober 2025;keine Daten;;;;");
      expect(lines[3]).toBe("November 2025;3250,00;1902,00;1348,00;2100,00;198,00");
      expect(lines[13]!.startsWith("September 2026;3670,00;1788,60;")).toBe(true);
    });

    it("contains only the chosen parts", async () => {
      const titles = (text: string) =>
        ["Monatsübersicht", "Budgets", "Prognose", "Sparziele", "Buchungen"].filter((title) =>
          text.split("\r\n").some((line) => line.replace("﻿", "") === title),
        );
      expect(titles(await csv(NOTHING))).toEqual(["Monatsübersicht"]);
      expect(titles(await csv({ ...NOTHING, goals: true }))).toEqual([
        "Monatsübersicht",
        "Sparziele",
      ]);
      expect(titles(await csv())).toEqual([
        "Monatsübersicht",
        "Budgets",
        "Prognose",
        "Sparziele",
        "Buchungen",
      ]);
    });

    it("has budgets, forecast and goals with German values", async () => {
      const text = await csv();
      expect(text).toContain("Freizeit;200,00;231,50;116;überschritten");
      expect(text).toContain("November 2026;1909,92;");
      expect(text).toContain("Notgroschen;3140,00;5000,00;63;30.06.2027;70");
      expect(text).toContain("keine Finanzberatung");
    });

    it("lists the bookings of the 12 months, oldest first, with dates as TT.MM.JJJJ", async () => {
      const text = await csv({ ...NOTHING, transactions: true });
      const lines = text.slice(text.indexOf("Buchungen\r\n")).trimEnd().split("\r\n").slice(2);
      const count = await prisma.transaction.count({
        where: { userId, month: { gte: "2025-10", lte: "2026-09" } },
      });
      expect(lines).toHaveLength(count);
      expect(lines[0]).toMatch(/^01\.11\.2025;/);
      expect(lines.some((line) => line.startsWith("12.10.2026"))).toBe(false);
      expect(lines.some((line) => line.includes(";-950,00"))).toBe(true);
    });

    it("writes a description that looks like a formula as text", async () => {
      expect(await csv()).toContain(";'=SUMME(A1);");
    });
  });

  describe("PDF", () => {
    it("is a PDF named after the month", async () => {
      const file = await createExport(userId, { format: "pdf", include: NOTHING }, NOW);
      expect(file.fileName).toBe("finanzuebersicht-2026-10.pdf");
      expect(file.contentType).toBe("application/pdf");
      expect(Buffer.from(file.content.subarray(0, 4)).toString()).toBe("%PDF");
    });

    it("has title, name, period, date and 12 months", async () => {
      const [first] = await pdf(NOTHING);
      for (const text of [
        "Finanzübersicht",
        "Jaro",
        "Oktober 2025 bis September 2026",
        "12.10.2026",
        "November 2025",
        "September 2026",
        "keine Daten",
      ]) {
        expect(first).toContain(text);
      }
    });

    it("has page number and disclaimer on every page", async () => {
      const pages = await pdf();
      expect(pages.length).toBeGreaterThan(3);
      pages.forEach((page, index) => {
        expect(page).toContain("Hochrechnung aus eigenen Buchungen, keine Finanzberatung.");
        expect(page).toContain(`Seite ${index + 1} von ${pages.length}`);
      });
    });

    it("contains only the chosen parts", async () => {
      const without = (await pdf(NOTHING)).join(" ");
      const all = (await pdf()).join(" ");
      for (const title of ["Budgets im Oktober 2026", "Prognose", "Sparziele", "Beschreibung"]) {
        expect(without).not.toContain(title);
        expect(all).toContain(title);
      }
      expect(all).toContain("Notgroschen");
    });

    it("embeds its fonts, so every reader shows them", async () => {
      const file = await createExport(userId, { format: "pdf", include: NOTHING }, NOW);
      const text = Buffer.from(file.content).toString("latin1");
      expect(text).toContain("Archivo");
      expect(text).toContain("FontFile2");
    });
  });

  it("works for an account without any data", async () => {
    const empty = await createUser();
    const file = await createExport(empty, { format: "csv", include: EVERYTHING }, NOW);
    expect(Buffer.from(file.content).toString("utf8")).toContain("Oktober 2025;keine Daten");
    const pages = await pdfPages(
      (await createExport(empty, { format: "pdf", include: EVERYTHING }, NOW)).content,
    );
    expect(pages[0]).toContain("keine Daten");
  });

  it("contains nothing of another user", async () => {
    const other = await createUser();
    const file = await createExport(other, { format: "csv", include: EVERYTHING }, NOW);
    const text = Buffer.from(file.content).toString("utf8");
    expect(text).not.toContain("REWE");
    expect(text).not.toContain("Notgroschen");
  });
});
