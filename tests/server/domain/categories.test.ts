import { describe, expect, it } from "vitest";
import { CATEGORY_COLORS } from "@/lib/palette";
import { nextFreeColor } from "@/server/domain/categories";

describe("nextFreeColor", () => {
  it("starts with the first palette color", () => {
    expect(nextFreeColor([])).toBe(CATEGORY_COLORS[0]);
  });

  it("takes the first free color, also in a gap", () => {
    expect(nextFreeColor([CATEGORY_COLORS[0], CATEGORY_COLORS[2]])).toBe(CATEGORY_COLORS[1]);
  });

  it("reuses colors in order once all are taken", () => {
    expect(nextFreeColor([...CATEGORY_COLORS])).toBe(CATEGORY_COLORS[0]);
    expect(nextFreeColor([...CATEGORY_COLORS, CATEGORY_COLORS[0]])).toBe(CATEGORY_COLORS[1]);
  });
});
