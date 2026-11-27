"use client";

import { useEffect } from "react";
import { THEME_COOKIE, themeFromSetting } from "@/lib/theme";

const YEAR_SECONDS = 365 * 24 * 60 * 60;

/**
 * Keeps <html data-theme> and the theme cookie in line with the saved setting, so the next page
 * load renders in the right theme from the start, also on another device.
 */
export function ThemeSync({ setting }: { setting: string }) {
  useEffect(() => {
    const theme = themeFromSetting(setting);
    if (document.documentElement.dataset.theme !== theme) {
      document.documentElement.dataset.theme = theme;
    }
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${THEME_COOKIE}=${setting}; Path=/; Max-Age=${YEAR_SECONDS}; SameSite=Lax${secure}`;
  }, [setting]);
  return null;
}
