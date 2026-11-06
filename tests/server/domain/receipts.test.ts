import { describe, expect, it } from "vitest";
import { sanitizeFileName } from "@/server/domain/receipts";

describe("sanitizeFileName", () => {
  it.each([
    ["beleg_rewe_12-10.jpg", "beleg_rewe_12-10.jpg"],
    ["../../etc/passwd", "passwd"],
    ["C:\\Users\\Anna\\beleg.png", "beleg.png"],
    ['bö"se<name>.pdf', "bösename.pdf"],
    ["zeile\r\numbruch.jpg", "zeileumbruch.jpg"],
    ["...versteckt.jpg", "versteckt.jpg"],
    ["", "beleg"],
    ["../", "beleg"],
  ])("turns %j into %j", (input, expected) => {
    expect(sanitizeFileName(input)).toBe(expected);
  });

  it("limits the length and keeps the extension", () => {
    const name = sanitizeFileName(`${"x".repeat(300)}.jpg`);
    expect(name).toHaveLength(120);
    expect(name.endsWith(".jpg")).toBe(true);
  });
});
