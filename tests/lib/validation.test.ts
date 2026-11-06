import { describe, expect, it } from "vitest";
import { z } from "zod";
import { bookingDateSchema, monthSchema, passwordSchema } from "@/lib/validation";

describe("validation", () => {
  it("has German default messages", () => {
    const { error } = z.object({ name: z.string() }).safeParse({});
    expect(error?.issues[0]?.message).toMatch(/Ungültige Eingabe/);
  });

  it.each(["2026-10-12", "2024-02-29", "2026-10-12T18:30:00+02:00", "2026-10-12T16:30:00Z"])(
    "accepts the date %s",
    (value) => {
      expect(bookingDateSchema.safeParse(value).success).toBe(true);
    },
  );

  it.each(["2026-02-30", "2026-13-01", "12.10.2026", "", "morgen", "2099-01-01"])(
    "refuses the date %j",
    (value) => {
      expect(bookingDateSchema.safeParse(value).success).toBe(false);
    },
  );

  it.each([
    ["2026-10", true],
    ["2026-13", false],
    ["2026-1", false],
  ])("checks the month %s", (value, valid) => {
    expect(monthSchema.safeParse(value).success).toBe(valid);
  });

  it.each([
    ["Sicheres-Passwort-1", true],
    ["Ärger-Überall-12", true],
    ["Kurz-1234", false],
    ["sicheres-passwort-1", false],
    ["SICHERES-PASSWORT-1", false],
    ["Sicheres-Passwort", false],
  ])("checks the password %s", (value, valid) => {
    expect(passwordSchema.safeParse(value).success).toBe(valid);
  });
});
