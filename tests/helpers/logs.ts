import { logger, setLogSink } from "@/server/log";

export interface CapturedLogs {
  /** Parsed log lines, oldest first. */
  lines: Record<string, unknown>[];
  /** All lines as written, for "contains nothing of …" checks. */
  text(): string;
  restore(): void;
}

/** Collects log lines at every level until restore() is called. Logging is silent in tests otherwise. */
export function captureLogs(): CapturedLogs {
  const raw: string[] = [];
  const previousLevel = logger.level;
  logger.level = "trace";
  setLogSink((line) => raw.push(line));
  return {
    get lines() {
      return raw.map((line) => JSON.parse(line) as Record<string, unknown>);
    },
    text: () => raw.join(""),
    restore() {
      setLogSink(undefined);
      logger.level = previousLevel;
    },
  };
}
