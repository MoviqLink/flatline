// @vitest-environment node
// Rules of the control panel: short files, credit lines only inside Sources, and land drawn under zones.
import { describe, expect, it } from "vitest";
import { isCode, isCss, isTestFile, listSourceFiles } from "./scan";

/** Files that were longer than the limit before this rule and are left as they were. */
const LONG_BEFORE = new Set([
  "src/test-support/iberia-test-bundle.ts",
  "src/test-support/test-bundle-zones.ts",
]);
export const MAX_LINES = 150;

const files = listSourceFiles();

describe("file length", () => {
  it(`keeps every source and stylesheet at ${MAX_LINES} lines or fewer`, () => {
    const long = files
      .filter(
        (f) => (isCode(f.path) || isCss(f.path)) && !isTestFile(f.path) && !LONG_BEFORE.has(f.path),
      )
      .filter((f) => f.text.split("\n").length - 1 > MAX_LINES)
      .map((f) => f.path);
    expect(long).toEqual([]);
  });
});

describe("credit lines", () => {
  it("are rendered only on the Credits page", () => {
    const renders = files
      .filter((f) => /\.tsx$/.test(f.path) && !isTestFile(f.path))
      .filter((f) => /creditLines\.map|<CreditLines\b/.test(f.text))
      .map((f) => f.path)
      .sort();
    expect(renders).toEqual(["src/sources/ArchiveCredits.tsx"]);
    const page = files.find((f) => f.path === "src/pages/SourcesPage.tsx")?.text ?? "";
    expect(page).toContain("<ArchiveCredits");
  });
});

describe("motion", () => {
  it("removes the reveal and the hero settle for reduced motion, and uses no keyframes", () => {
    const motion = files.find((f) => f.path === "src/styles/motion.css")?.text ?? "";
    expect(motion).toMatch(
      /prefers-reduced-motion:\s*reduce[\s\S]*\.reveal[\s\S]*transition:\s*none/,
    );
    expect(files.some((f) => /@keyframes/.test(f.text))).toBe(false);
  });
});
