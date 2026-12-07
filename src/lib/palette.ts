/** Category colors in their fixed order, checked for color vision deficiency (DESIGN.md). */
export const CATEGORY_COLORS = [
  "#3987E5",
  "#D95926",
  "#199E70",
  "#C98500",
  "#D55181",
  "#008300",
  "#9085E9",
] as const;

export const INCOME_COLOR = "#7AA8FF";

/**
 * Darker steps of the same hue for the light theme, where the original stays under 3:1 against
 * the light page background (#f4f6fb). The stored value is never changed.
 */
const LIGHT_STEP: Record<string, string> = {
  "#199E70": "#18996D",
  "#C98500": "#B97A00",
  "#9085E9": "#847AD6",
  "#7AA8FF": "#6286CC",
};

/** A category colour for CSS that follows the theme: the darker step in light, the original in dark. */
export function categoryColor(hex: string): string {
  const light = LIGHT_STEP[hex.toUpperCase()];
  return light ? `light-dark(${light}, ${hex})` : hex;
}
