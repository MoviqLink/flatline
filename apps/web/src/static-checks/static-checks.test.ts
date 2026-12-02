// @vitest-environment node
// Task 26.1: the source and stylesheet scans, run over the real files of apps/web.
import { describe, expect, it } from "vitest";
import { contrastRatio } from "../styles/contrast";
import { TEXT_PAIRS } from "../styles/pairs";
import { TOKENS } from "../styles/tokens";
import {
  effectFindings,
  emojiFindings,
  fetchFindings,
  foreignUrlFindings,
  hexColourFindings,
  importFindings,
  motionFindings,
  serviceFindings,
} from "./rules";
import {
  describeFindings,
  isCss,
  listBuiltFiles,
  listSourceFiles,
  stripComments,
  type Finding,
} from "./scan";

const files = listSourceFiles();
const built = listBuiltFiles();
const none = (findings: readonly Finding[]): void => expect(describeFindings(findings)).toBe("");

describe("source scan (apps/web/src, index.html)", () => {
  it("lists the application files", () => {
    expect(files.some((f) => f.path === "src/App.tsx")).toBe(true);
    expect(files.some((f) => f.path === "src/styles/base.css")).toBe(true);
    expect(files.some((f) => f.path === "index.html")).toBe(true);
  });
  it("has no `infinite` and no setInterval call (Requirement 21.6)", () =>
    none(motionFindings(files)));
  it("has no URL to a foreign origin outside the allow-list (Requirement 22.3)", () =>
    none(foreignUrlFindings(files)));
  it("fetches only same-origin relative addresses (Requirement 22.2)", () =>
    none(fetchFindings(files)));
  it("has no literal hex colour outside styles/tokens.ts and tokens.css", () =>
    none(hexColourFindings(files)));
  it("has no gradient, glow, shadow, backdrop filter or animation property", () =>
    none(effectFindings(files)));
  it("imports no chart library or other package outside the dependency plan", () =>
    none(importFindings(files)));
  it("writes no cookie and names no analytics host, font service or remote stylesheet", () =>
    none(serviceFindings(files)));
  it("holds no emoji code point", () => none(emojiFindings(files)));
});

describe("built output scan (apps/web/dist/site)", () => {
  const title = built
    ? "has no URL to a foreign origin outside the allow-list"
    : "dist/site does not exist: built-output scan skipped, source scan only (task 27 gates the build)";
  it(title, () => none(built ? foreignUrlFindings(built) : []));
});

describe("text contrast of the token pairs (Requirement 20.6)", () => {
  for (const [text, background] of TEXT_PAIRS) {
    it(`${text} on ${background} is at least 4.5:1`, () => {
      expect(contrastRatio(TOKENS[text], TOKENS[background])).toBeGreaterThanOrEqual(4.5);
    });
  }
  it("every colour a stylesheet uses for text is a token of pairs.ts, and never --stale", () => {
    const paired = new Set(TEXT_PAIRS.map(([text]) => text as string));
    const used = files
      .filter((f) => isCss(f.path))
      .flatMap((f) => [
        ...stripComments(f.text, false).matchAll(/(?<![-\w])color:\s*var\((--[\w-]+)\)/g),
      ])
      .map((m) => m[1] as string);
    expect(used.filter((token) => !paired.has(token))).toEqual([]);
  });
});
