import { afterEach, describe, expect, it, vi } from "vitest";
import { currentTime } from "@/lib/clock";

describe("currentTime", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("is the real time without APP_FIXED_TIME", () => {
    vi.stubEnv("APP_FIXED_TIME", "");
    expect(Math.abs(currentTime().getTime() - Date.now())).toBeLessThan(1000);
  });

  it("uses the fixed time in development and tests", () => {
    vi.stubEnv("APP_FIXED_TIME", "2026-10-12T10:00:00+02:00");
    expect(currentTime().toISOString()).toBe("2026-10-12T08:00:00.000Z");
  });

  it("ignores the fixed time in production", () => {
    vi.stubEnv("APP_FIXED_TIME", "2026-10-12T10:00:00+02:00");
    vi.stubEnv("NODE_ENV", "production");
    expect(Math.abs(currentTime().getTime() - Date.now())).toBeLessThan(1000);
  });

  it("ignores a value that is no date", () => {
    vi.stubEnv("APP_FIXED_TIME", "morgen");
    expect(Math.abs(currentTime().getTime() - Date.now())).toBeLessThan(1000);
  });
});
