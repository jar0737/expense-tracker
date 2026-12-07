import { describe, expect, it } from "vitest";
import { CATEGORY_COLORS, INCOME_COLOR, categoryColor } from "@/lib/palette";

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5]
    .map((index) => parseInt(hex.slice(index, index + 2), 16) / 255)
    .map((value) => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)) as [
    number,
    number,
    number,
  ];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string) {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (high + 0.05) / (low + 0.05);
}

/** The colour that is shown in one theme. */
function shown(hex: string, theme: "light" | "dark") {
  const match = /^light-dark\((#\w{6}), (#\w{6})\)$/.exec(categoryColor(hex));
  if (!match) return hex;
  return theme === "light" ? match[1]! : match[2]!;
}

describe("categoryColor", () => {
  it.each([...CATEGORY_COLORS, INCOME_COLOR])(
    "%s reaches 3:1 on the page in both themes",
    (hex) => {
      expect(contrast(shown(hex, "light"), "#f4f6fb")).toBeGreaterThanOrEqual(3);
      expect(contrast(shown(hex, "light"), "#ffffff")).toBeGreaterThanOrEqual(3);
      expect(contrast(shown(hex, "dark"), "#050811")).toBeGreaterThanOrEqual(3);
      expect(contrast(shown(hex, "dark"), "#0b1226")).toBeGreaterThanOrEqual(3);
    },
  );

  it("keeps colours that are already fine and the original in dark", () => {
    expect(categoryColor("#3987E5")).toBe("#3987E5");
    expect(categoryColor("#C98500")).toBe("light-dark(#B97A00, #C98500)");
  });
});
