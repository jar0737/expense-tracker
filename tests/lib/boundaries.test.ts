import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const LIB = path.resolve(import.meta.dirname, "../../src/lib");

/** src/lib is shared with the browser: it must not pull in server code or server configuration. */
describe("src/lib", () => {
  const files = readdirSync(LIB, { recursive: true, encoding: "utf8" })
    .filter((file) => /\.tsx?$/.test(file))
    .map((file) => file.replaceAll("\\", "/"));

  it.each(files.filter((file) => file !== "env.ts"))(
    "%s imports nothing from src/server or env",
    (file) => {
      const source = readFileSync(path.join(LIB, file), "utf8");
      const imports = [...source.matchAll(/from\s+"([^"]+)"/g)].map((match) => match[1]);
      expect(
        imports.filter((target) => /^@\/server|\/server\/|^@\/lib\/env$|^\.\/env$/.test(target!)),
      ).toEqual([]);
    },
  );
});
