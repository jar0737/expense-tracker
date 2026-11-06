import { CATEGORY_COLORS } from "@/lib/palette";

/**
 * The first palette color nobody uses yet. When all are taken, colors repeat in order;
 * the frontend then tells them apart with a pattern (DESIGN.md).
 */
export function nextFreeColor(usedColors: string[]): string {
  const free = CATEGORY_COLORS.find((color) => !usedColors.includes(color));
  return free ?? CATEGORY_COLORS[usedColors.length % CATEGORY_COLORS.length]!;
}
