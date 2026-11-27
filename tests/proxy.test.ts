import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import nextConfig from "../next.config";
import { config, proxy } from "@/proxy";

function directives(response: { headers: Headers }): Map<string, string> {
  const policy = response.headers.get("content-security-policy") ?? "";
  return new Map(
    policy.split("; ").map((part) => {
      const [name = "", ...values] = part.split(" ");
      return [name, values.join(" ")];
    }),
  );
}

const page = () =>
  proxy(
    new NextRequest("http://localhost:3000/buchungen", {
      headers: { cookie: "better-auth.session_token=abc.def" },
    }),
  );

describe("protected pages", () => {
  it("sends a visitor without session cookie to the login, with the way back", () => {
    const response = proxy(new NextRequest("http://localhost:3000/buchungen?monat=2026-10"));
    expect(response.status).toBe(307);
    const target = new URL(response.headers.get("location")!);
    expect(target.pathname).toBe("/anmelden");
    expect(target.searchParams.get("weiter")).toBe("/buchungen?monat=2026-10");
  });

  it("lets public pages through without a session", () => {
    for (const path of ["/", "/anmelden", "/registrieren", "/passwort-vergessen"]) {
      const response = proxy(new NextRequest(`http://localhost:3000${path}`));
      expect(response.headers.get("location")).toBeNull();
    }
  });

  it("lets a request with a session cookie through, also the secure one", () => {
    expect(page().headers.get("location")).toBeNull();
    const secure = proxy(
      new NextRequest("https://budget.example.de/konto", {
        headers: { cookie: "__Secure-better-auth.session_token=abc.def" },
      }),
    );
    expect(secure.headers.get("location")).toBeNull();
  });
});

describe("content security policy of pages", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("allows only own sources, and nobody may frame the app", () => {
    const policy = directives(page());
    expect(policy.get("default-src")).toBe("'self'");
    expect(policy.get("connect-src")).toBe("'self'");
    expect(policy.get("object-src")).toBe("'none'");
    expect(policy.get("base-uri")).toBe("'self'");
    expect(policy.get("form-action")).toBe("'self'");
    expect(policy.get("frame-ancestors")).toBe("'none'");
  });

  it("allows scripts with a nonce only", () => {
    const script = directives(page()).get("script-src")!;
    expect(script).toMatch(/^'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'$/);
    expect(script).not.toContain("unsafe");
  });

  it("allows style elements with a nonce only, and style attributes for animations", () => {
    const policy = directives(page());
    expect(policy.get("style-src")).not.toContain("unsafe-inline");
    expect(policy.get("style-src-attr")).toBe("'unsafe-inline'");
  });

  it("allows receipt images from the storage", () => {
    expect(directives(page()).get("img-src")).toBe("'self' blob: data: http://localhost:9000");
  });

  it("uses a new nonce for every request", () => {
    expect(directives(page()).get("script-src")).not.toBe(directives(page()).get("script-src"));
  });

  it("hands the policy to Next.js, which takes the nonce from it", () => {
    const response = page();
    expect(response.headers.get("x-middleware-request-content-security-policy")).toBe(
      response.headers.get("content-security-policy"),
    );
  });

  it("allows eval in development only, where React needs it", () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(directives(page()).get("script-src")).toContain("'unsafe-eval'");
    vi.stubEnv("NODE_ENV", "production");
    expect(directives(page()).get("script-src")).not.toContain("'unsafe-eval'");
  });

  it("leaves the API out, so uploads are not buffered by the proxy", () => {
    expect(config.matcher[0]!.source).toContain("(?!api|");
  });
});

describe("headers of every response", () => {
  const headersFor = async (source: string) => {
    const rules = await nextConfig.headers!();
    const rule = rules.find((candidate) => candidate.source === source)!;
    return new Map(rule.headers.map(({ key, value }) => [key, value]));
  };

  it("are set for all paths", async () => {
    const headers = await headersFor("/:path*");
    expect(headers.get("Strict-Transport-Security")).toBe("max-age=63072000; includeSubDomains");
    expect(headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(headers.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(headers.get("Permissions-Policy")).toContain("camera=(self)");
    expect(headers.get("Permissions-Policy")).toContain("microphone=()");
    expect(headers.get("Cross-Origin-Opener-Policy")).toBe("same-origin");
  });

  it("forbid everything in API answers, and keep them out of caches", async () => {
    const headers = await headersFor("/api/:path*");
    expect(headers.get("Content-Security-Policy")).toBe(
      "default-src 'none'; frame-ancestors 'none'",
    );
    expect(headers.get("Cache-Control")).toBe("no-store");
  });

  it("do not name the framework", () => {
    expect(nextConfig.poweredByHeader).toBe(false);
  });
});
