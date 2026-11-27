import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";

function contentSecurityPolicy(nonce: string): string {
  // React needs eval in development, for error stacks from the server.
  const evalInDev = process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : "";
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${evalInDev}`,
    `style-src 'self' 'nonce-${nonce}'`,
    // Animations set style attributes. Style elements still need the nonce.
    "style-src-attr 'unsafe-inline'",
    `img-src 'self' blob: data: ${new URL(env.S3_ENDPOINT).origin}`,
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

/** Pages of the app; without a session cookie they lead to the login. */
export const PROTECTED_PATHS = [
  "/uebersicht",
  "/buchungen",
  "/erfassen",
  "/budgets",
  "/auswertung",
  "/prognose",
  "/sparziele",
  "/konto",
];

function isProtected(pathname: string): boolean {
  return PROTECTED_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

/**
 * Gives every page its own nonce; Next.js reads it from the policy and adds it to its scripts.
 * Sends visitors without a session cookie from the app pages to the login. The cookie is only
 * a hint here; the app layout checks the session itself.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (isProtected(pathname) && !getSessionCookie(request)) {
    const login = new URL("/anmelden", request.url);
    login.searchParams.set("weiter", pathname + search);
    return NextResponse.redirect(login);
  }

  const policy = contentSecurityPolicy(Buffer.from(crypto.randomUUID()).toString("base64"));
  const headers = new Headers(request.headers);
  headers.set("Content-Security-Policy", policy);

  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  return response;
}

export const config = {
  matcher: [
    {
      // Not for the API: the proxy buffers request bodies and would cut off large receipts.
      source: "/((?!api|_next/static|_next/image|favicon.ico).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
