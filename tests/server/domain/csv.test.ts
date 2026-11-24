import { describe, expect, it } from "vitest";
import { csvAmount, toCsv } from "@/server/domain/csv";

const BOM = "﻿";

describe("csvAmount", () => {
  it.each([
    [0, "0,00"],
    [5, "0,05"],
    [123456, "1234,56"],
    [-1250, "-12,50"],
    [100000000, "1000000,00"],
  ])("writes %i cents as %s", (cents, expected) => {
    expect(csvAmount(cents).number).toBe(expected);
  });
});

describe("toCsv", () => {
  const row = (...cells: Parameters<typeof toCsv>[0][number]["rows"][number]) =>
    toCsv([{ title: "T", header: ["A"], rows: [cells] }]).split("\r\n")[2];

  it("starts with a BOM and separates sections with an empty line", () => {
    const csv = toCsv([
      { title: "Erster", header: ["A", "B"], rows: [["x", "y"]] },
      { title: "Zweiter", header: ["C"], rows: [] },
    ]);
    expect(csv).toBe(`${BOM}Erster\r\nA;B\r\nx;y\r\n\r\nZweiter\r\nC\r\n`);
  });

  it.each([
    ["a semicolon", "a;b", '"a;b"'],
    ["quotes", 'sagt "hallo"', '"sagt ""hallo"""'],
    ["a line break", "a\nb", '"a\nb"'],
    ["a carriage return", "a\rb", '"a\rb"'],
    ["umlauts", "Bäckerei Größe", "Bäckerei Größe"],
  ])("escapes %s", (_name, text, expected) => {
    expect(row(text)).toBe(expected);
  });

  it.each(["=SUMME(A1)", "+49 123", "-5", "@name", "\tx"])("defuses the formula %j", (text) => {
    expect(row(text)).toBe(`'${text}`);
  });

  it("defuses and quotes at the same time", () => {
    expect(row('=A1;"x"')).toBe(`"'=A1;""x"""`);
  });

  it("leaves negative amounts as numbers", () => {
    expect(row(csvAmount(-1250))).toBe("-12,50");
  });

  it("leaves missing values empty", () => {
    expect(row("a", null, "b")).toBe("a;;b");
  });
});
