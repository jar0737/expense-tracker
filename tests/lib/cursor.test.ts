import { describe, expect, it } from "vitest";
import { decodeCursor, encodeCursor } from "@/lib/cursor";

describe("cursor", () => {
  it("survives the round trip", () => {
    const cursor = { at: new Date("2026-10-12T10:00:00.000Z"), id: "abc" };
    expect(decodeCursor(encodeCursor(cursor))).toEqual(cursor);
  });

  it.each(["", "nonsense", Buffer.from("2026-10-12|").toString("base64url")])(
    "rejects %j",
    (value) => {
      expect(() => decodeCursor(value)).toThrow("Die Eingabe ist ungültig.");
    },
  );
});
