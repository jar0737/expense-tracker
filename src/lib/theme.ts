/** The theme setting of a user, mirrored in a cookie so the first paint already has it. */
export const THEME_COOKIE = "theme";

export type Theme = "dark" | "light" | "system";

export function themeFromSetting(value: string | undefined | null): Theme {
  switch (value?.toUpperCase()) {
    case "LIGHT":
      return "light";
    case "SYSTEM":
      return "system";
    default:
      return "dark";
  }
}
