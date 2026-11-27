import { AsyncLocalStorage } from "node:async_hooks";
import pino from "pino";
import { env } from "@/lib/env";

const REDACTED = "[redacted]";

/** Keys whose values never reach a log: money, texts typed by users, contact data and secrets. */
const SENSITIVE_KEY =
  /cents$|password|token|secret|cookie|authorization|^(description|note|accountnotes|email|firstname|lastname|filename|storagekey|url|q|query|body|ip|message)$/i;
const EMAIL = /[^\s@"'<>,;]+@[^\s@"'<>,;]+\.[^\s@"'<>,;]+/g;
/** Links carry tokens: verification, password reset, signed receipt URLs. */
const LINK = /\b[a-z][a-z0-9+.-]*:\/\/\S+/gi;
const ERROR_CODE = /^[A-Za-z0-9_.-]{1,40}$/;
const MAX_DEPTH = 8;

/** Removes links and e-mail addresses from free text. */
export function scrubText(text: string): string {
  return text.replace(LINK, REDACTED).replace(EMAIL, REDACTED);
}

/** A copy without sensitive fields, at any depth. */
export function scrub(value: unknown, depth = 0): unknown {
  if (typeof value === "string") return scrubText(value);
  if (isErrorLike(value)) return errorInfo(value);
  if (typeof value !== "object" || value === null) return value;
  if (depth >= MAX_DEPTH) return REDACTED;
  if (Array.isArray(value)) return value.map((item) => scrub(item, depth + 1));
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      SENSITIVE_KEY.test(key) ? REDACTED : scrub(item, depth + 1),
    ]),
  );
}

/**
 * What a log may say about an error: its name, a short code and the stack frames.
 * Never the message: messages of database, storage and mail errors can contain user data.
 */
export function errorInfo(error: unknown): Record<string, unknown> {
  if (typeof error !== "object" || error === null) return { name: typeof error };
  const { name, code, stack } = error as { name?: unknown; code?: unknown; stack?: unknown };
  const frames = (typeof stack === "string" ? stack : "")
    .split("\n")
    .filter((line) => line.trimStart().startsWith("at "))
    .map((line) => line.trim());
  return {
    name: typeof name === "string" ? name : (error.constructor?.name ?? "object"),
    ...(typeof code === "string" && ERROR_CODE.test(code) ? { code } : {}),
    ...(typeof code === "number" ? { code } : {}),
    ...(frames.length > 0 ? { stack: frames } : {}),
  };
}

/** Errors from other realms or libraries do not always pass `instanceof Error`. */
function isErrorLike(value: unknown): boolean {
  return (
    value instanceof Error ||
    (typeof value === "object" && value !== null && "stack" in value && "message" in value)
  );
}

// --- Request context -------------------------------------------------------------------------

export interface RequestContext {
  requestId: string;
}

export const requestContext = new AsyncLocalStorage<RequestContext>();

// --- Logger ----------------------------------------------------------------------------------

type Sink = (line: string) => void;
let sink: Sink | undefined;

/** Sends log lines elsewhere, for tests. Without an argument, lines go to stdout again. */
export function setLogSink(next?: Sink): void {
  sink = next;
}

export const logger = pino(
  {
    level: env.LOG_LEVEL,
    base: undefined,
    timestamp: pino.stdTimeFunctions.isoTime,
    // No `err` serializer: pino runs it after formatters.log, where scrub() has already turned
    // every error into errorInfo(); a second pass would lose the stack frames.
    formatters: {
      level: (label) => ({ level: label }),
      log: (object) => scrub(object) as Record<string, unknown>,
    },
    mixin: () => {
      const context = requestContext.getStore();
      return context ? { requestId: context.requestId } : {};
    },
    hooks: {
      // Messages are fixed texts in this app; this catches what libraries put into them.
      logMethod(args, method) {
        const cleaned = args.map((arg) => (typeof arg === "string" ? scrubText(arg) : arg));
        method.apply(this, cleaned as Parameters<typeof method>);
      },
    },
  },
  {
    write(line: string) {
      if (sink) sink(line);
      else process.stdout.write(line);
    },
  },
);

// --- Better Auth -----------------------------------------------------------------------------

/** Routes Better Auth's own output through the logger, with the same redaction. The logger filters by level. */
export const betterAuthLogger = {
  level: "debug" as const,
  log(level: "debug" | "info" | "warn" | "error", message: string, ...args: unknown[]) {
    logger[level]({ source: "better-auth", details: args.map((arg) => scrub(arg)) }, message);
  },
};
