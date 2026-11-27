/** pnpm openapi: writes docs/openapi.yaml from the Zod schemas in src/lib/api/. */
import { writeFileSync } from "node:fs";
import path from "node:path";
import { openApiYaml } from "../src/lib/api/openapi";

export const OPENAPI_FILE = path.resolve(import.meta.dirname, "../.claude/docs/openapi.yaml");

writeFileSync(OPENAPI_FILE, openApiYaml());
console.log(`Geschrieben: ${path.relative(process.cwd(), OPENAPI_FILE)}`);
