import { readdirSync } from "node:fs";
import path from "node:path";

export const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;
const API_DIR = path.resolve(import.meta.dirname, "../../src/app/api");

export type Handler = (
  request: Request,
  context: { params: Promise<unknown> },
) => Promise<Response>;

export interface Route {
  /** For example "PATCH /api/transactions/[id]". */
  key: string;
  method: (typeof METHODS)[number];
  /** For example "/api/transactions/[id]". */
  path: string;
  handler: Handler;
}

/** Every method of every route file under src/app/api. */
export async function discoverRoutes(): Promise<Route[]> {
  const files = readdirSync(API_DIR, { recursive: true, encoding: "utf8" })
    .map((file) => file.replaceAll("\\", "/"))
    .filter((file) => file === "route.ts" || file.endsWith("/route.ts"))
    .sort();

  const routes: Route[] = [];
  for (const file of files) {
    const routePath = `/api/${file.slice(0, -"route.ts".length)}`.replace(/\/$/, "");
    const exports = (await import(path.join(API_DIR, file))) as Record<string, unknown>;
    for (const method of METHODS) {
      const handler = exports[method];
      if (typeof handler === "function") {
        routes.push({
          key: `${method} ${routePath}`,
          method,
          path: routePath,
          handler: handler as Handler,
        });
      }
    }
  }
  return routes;
}

/** Fills the dynamic segments of a route path. */
export function fillPath(routePath: string, params: Record<string, string>): string {
  return routePath.replace(/\[(?:\.\.\.)?([^\]]+)\]/g, (_, name: string) => {
    const value = params[name];
    if (value === undefined) throw new Error(`Missing param ${name} for ${routePath}`);
    return encodeURIComponent(value);
  });
}
