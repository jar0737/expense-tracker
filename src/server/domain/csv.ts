const BOM = "﻿";
const FORMULA_START = /^[=+\-@\t\r]/;

/** Text is escaped and made safe for spreadsheets; a number is written as it is. */
export type CsvCell = string | { number: string } | null;

export type CsvSection = { title: string; header: string[]; rows: CsvCell[][] };

/** An amount with a decimal comma and without thousands separators, so Excel reads a number. */
export function csvAmount(cents: number): { number: string } {
  const abs = Math.abs(cents);
  const rest = String(abs % 100).padStart(2, "0");
  return { number: `${cents < 0 ? "-" : ""}${Math.floor(abs / 100)},${rest}` };
}

function cellText(cell: CsvCell): string {
  if (cell === null) return "";
  if (typeof cell !== "string") return cell.number;
  // A leading apostrophe keeps spreadsheets from running user text as a formula.
  const safe = FORMULA_START.test(cell) ? `'${cell}` : cell;
  return /[;"\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** German Excel opens this without an import dialog: BOM, semicolons and CRLF. */
export function toCsv(sections: CsvSection[]): string {
  const blocks = sections.map((section) =>
    [[section.title], section.header, ...section.rows]
      .map((cells) => `${cells.map(cellText).join(";")}\r\n`)
      .join(""),
  );
  return BOM + blocks.join("\r\n");
}
