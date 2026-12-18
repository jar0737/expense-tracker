/**
 * pnpm landing:scene
 *
 * Renders the 3D October scene of the start page from the template
 * .claude/docs/mockup/landing-3d.html into still images under public/landing/.
 *
 * The start page has no motion (decision of 27.11.2026): the scene stands in its final state
 * with the camera at scroll position 0. A still image of exactly that is the same picture,
 * without three.js and WebGL in the browser (step 21: bundle and LCP). The template already
 * does this under prefers-reduced-motion; the script only hides the page over the canvas.
 *
 * The template's camera steps back by aspect ratio (< 1: ×1.55, < 1.4: ×1.2, else ×1), so
 * there is one image per step. The page picks one with media queries on the aspect ratio and
 * scales it with object-fit: cover. Needs internet: the template loads three.js from unpkg.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";

const ROOT = path.resolve(import.meta.dirname, "..");
const TEMPLATE = path.join(ROOT, ".claude/docs/mockup/landing-3d.html");
const OUT = path.join(ROOT, "public/landing");

const SHOTS = [
  { name: "wide", width: 1440, height: 900, scale: 1.5 },
  { name: "medium", width: 1024, height: 820, scale: 1.5 },
  { name: "tall", width: 390, height: 844, scale: 1.75 },
] as const;

const QUALITY = 0.8;

async function main() {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
  });
  try {
    for (const shot of SHOTS) {
      const context = await browser.newContext({
        viewport: { width: shot.width, height: shot.height },
        deviceScaleFactor: shot.scale,
        reducedMotion: "reduce",
        colorScheme: "dark",
      });
      const page = await context.newPage();
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(pathToFileURL(TEMPLATE).href, { waitUntil: "networkidle" });
      await page.addStyleTag({ content: ".page, .skip, dialog { display: none !important; }" });
      // The scene renders per frame; give it a few after the layout change.
      await page.waitForTimeout(1_500);
      if (errors.length) throw new Error(`${shot.name}: ${errors.join("; ")}`);

      const png = await page.locator("#month3d").screenshot({ type: "png" });
      // Encode as WebP in the browser, which needs no image library here.
      const webp = await page.evaluate(
        async ({ data, quality }) => {
          const image = new Image();
          image.src = `data:image/png;base64,${data}`;
          await image.decode();
          const canvas = document.createElement("canvas");
          canvas.width = image.naturalWidth;
          canvas.height = image.naturalHeight;
          canvas.getContext("2d")!.drawImage(image, 0, 0);
          return canvas.toDataURL("image/webp", quality).split(",")[1]!;
        },
        { data: png.toString("base64"), quality: QUALITY },
      );
      const file = path.join(OUT, `scene-${shot.name}.webp`);
      writeFileSync(file, Buffer.from(webp, "base64"));
      console.log(
        `${path.relative(ROOT, file)}: ${Math.round(Buffer.from(webp, "base64").length / 1024)} kB`,
      );
      await context.close();
    }
  } finally {
    await browser.close();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
