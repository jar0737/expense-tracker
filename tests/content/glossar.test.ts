import { describe, expect, it } from "vitest";
import { GLOSSAR } from "@/content/glossar";

describe("GLOSSAR", () => {
  it("explains the terms named in step 20", () => {
    expect(Object.values(GLOSSAR).map((entry) => entry.term)).toEqual([
      "Budget",
      "Auslastung",
      "Warnschwelle",
      "Prognose",
      "Übertrag",
      "Plan-Tempo",
      "Fixkosten",
    ]);
  });

  it.each(Object.values(GLOSSAR))("keeps $term to at most two sentences", ({ text }) => {
    const sentences = text.split(/(?<=[.!?])\s+/).filter(Boolean);
    expect(sentences.length).toBeGreaterThan(0);
    expect(sentences.length).toBeLessThanOrEqual(2);
  });
});
