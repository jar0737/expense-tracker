import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(import.meta.dirname, "../..");
const doc = readFileSync(path.join(ROOT, ".claude/docs/ABNAHME.md"), "utf8");
const references = [...doc.matchAll(/`(tests\/[^`]+)` › „([^“]+)“/g)].map(([, file, title]) => ({
  file: file!,
  title: title!,
}));

/** docs/ABNAHME.md names tests by file and title; renaming a test must not leave it stale. */
describe("docs/ABNAHME.md", () => {
  it("names tests", () => {
    expect(references.length).toBeGreaterThan(50);
  });

  it.each(references.map(({ file, title }) => [file, title] as const))(
    "%s has the test „%s“",
    (file, title) => {
      const source = readFileSync(path.join(ROOT, file), "utf8");
      expect(source).toContain(`"${title}"`);
    },
  );

  it("has a ticked box for every user story of SPEC 2", () => {
    const spec = readFileSync(path.join(ROOT, ".claude/docs/SPEC.md"), "utf8");
    const section = spec.slice(spec.indexOf("## 2."), spec.indexOf("## 3."));
    const stories = [...section.matchAll(/^\| ((?:US|QA)-\d+) \|/gm)].map((match) => match[1]!);
    expect(stories.length).toBeGreaterThan(15);
    for (const story of stories) {
      const part = doc.slice(doc.indexOf(`### ${story} `));
      expect(doc, story).toContain(`### ${story} `);
      expect(part.slice(0, part.indexOf("\n### ", 4)), story).toMatch(/- \[x\]/);
    }
  });
});
