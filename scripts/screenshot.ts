/**
 * pnpm shot <path> [--base http://localhost:3000] [--out dir] [--widths 1440,390] [--login] [--light] [--reduced]
 *
 * Screenshots of a page at 1440 and 390 px width, for comparing with the mockup. Reports
 * console errors and whether the page scrolls sideways. --login signs in as the demo user.
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(`--${name}`);
const option = (name: string, fallback: string) => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 && args[index + 1] ? args[index + 1]! : fallback;
};
const valued = new Set(["--base", "--out", "--widths"]);
const positional = args.filter(
  (arg, index) => !arg.startsWith("--") && !valued.has(args[index - 1] ?? ""),
);
const target = `/${(positional[0] ?? "").replace(/^\/+/, "")}`;
const base = option("base", "http://localhost:3000");
const out = option("out", "screenshots");
const name = target.replace(/^\//, "").replace(/[/?=&]/g, "_") || "start";

async function main() {
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  try {
    const widths = option("widths", "1440,390").split(",").map(Number);
    for (const width of widths) {
      const height = width < 768 ? 844 : width < 1280 ? 1024 : 900;
      const context = await browser.newContext({
        viewport: { width, height },
        colorScheme: flag("light") ? "light" : "dark",
        reducedMotion: flag("reduced") ? "reduce" : "no-preference",
        // Only to switch animations off before the shot; the page itself keeps its CSP.
        bypassCSP: true,
      });
      if (flag("light")) {
        await context.addCookies([{ name: "theme", value: "LIGHT", url: base }]);
      }
      const page = await context.newPage();
      const errors: string[] = [];
      page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
      page.on("pageerror", (error) => errors.push(error.message));
      if (flag("login")) {
        const response = await page.request.post(`${base}/api/auth/sign-in/email`, {
          headers: { origin: base },
          data: { email: "demo@expenses.local", password: "Demo-Passwort-2026" },
        });
        if (!response.ok()) throw new Error(`Anmeldung fehlgeschlagen: ${response.status()}`);
      }
      await page.goto(`${base}${target}`, { waitUntil: "networkidle" });
      // Let the loading sequences finish.
      await page.waitForTimeout(flag("reduced") ? 500 : 4000);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      const file = path.join(out, `${name}-${width}${flag("light") ? "-light" : ""}.png`);
      // A full-page capture in Chromium starts CSS animations over. Every animation of the app
      // ends in the element's own style, so switching them off shows the settled page.
      await page.addStyleTag({ content: "*, *::before, *::after { animation: none !important; }" });
      await page.screenshot({ path: file, fullPage: true });
      console.log(
        `${file}  ${overflow > 0 ? `SCROLLT SEITLICH um ${overflow}px` : "kein seitliches Scrollen"}${errors.length ? `  ${errors.length} Fehler, zuerst: ${errors[0]!.slice(0, 160)}` : ""}`,
      );
      await context.close();
    }
  } finally {
    await browser.close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
