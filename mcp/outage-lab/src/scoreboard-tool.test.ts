import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { scoreboardTool } from "./scoreboard-tool.ts";
import { createFilteredRepo, type FilteredRepo } from "./test-support/fixture-repo.ts";
import { connectHarness, type TestHarness } from "./test-support/harness.ts";

const FILE = "validation/scoreboard.json";

type Result = Awaited<ReturnType<TestHarness["call"]>>;

function text(result: Result): string {
  return (result.content as { type: string; text: string }[])[0]?.text ?? "";
}

let repo: FilteredRepo | undefined;
let harness: TestHarness | undefined;

afterEach(async () => {
  await harness?.close();
  repo?.cleanup();
  harness = undefined;
  repo = undefined;
});

/** The real scoreboard is always hidden, so writeFile never writes through a symlink. */
async function setup(content?: string): Promise<{ call: () => Promise<Result>; path: string }> {
  repo = createFilteredRepo({ hideScoreboard: true });
  if (content !== undefined) repo.writeFile(FILE, content);
  harness = await connectHarness([scoreboardTool], repo.root);
  const h = harness;
  return { call: () => h.call("scoreboard"), path: join(repo.root, FILE) };
}

function snapshot(path: string): { content: string; mtimeMs: number } {
  return { content: readFileSync(path, "utf8"), mtimeMs: statSync(path).mtimeMs };
}

describe("scoreboard", () => {
  it("answers not-built-yet, not as an error, when the file is absent", async () => {
    const { call, path } = await setup();
    const result = await call();
    expect(result.isError).not.toBe(true);
    expect(JSON.parse(text(result))).toMatchObject({ status: "not-built-yet" });
    expect(() => statSync(path)).toThrow();
  });

  it("returns the headline unchanged and leaves the file untouched", async () => {
    const headline = { detected: [1, 2, { a: null }], text: "x", nested: { n: 0.5, ok: true } };
    const { call, path } = await setup(JSON.stringify({ headline, other: 1 }));
    const before = snapshot(path);
    const result = await call();
    expect(result.isError).not.toBe(true);
    const answer = JSON.parse(text(result)) as { status: string; headline: unknown };
    expect(answer.status).toBe("ok");
    expect(answer.headline).toEqual(headline);
    expect(snapshot(path)).toEqual(before);
  });

  it("answers no-headline with the top-level keys when there is no headline key", async () => {
    const { call, path } = await setup(JSON.stringify({ alpha: 1, beta: [2] }));
    const before = snapshot(path);
    const result = await call();
    expect(result.isError).not.toBe(true);
    expect(JSON.parse(text(result))).toEqual({ status: "no-headline", keys: ["alpha", "beta"] });
    expect(snapshot(path)).toEqual(before);
  });

  it("returns an error naming the file when the content is not valid JSON", async () => {
    const { call, path } = await setup("{ not json");
    const before = snapshot(path);
    const result = await call();
    expect(result.isError).toBe(true);
    expect(text(result)).toContain(FILE);
    expect(text(result)).toContain("invalid JSON");
    expect(snapshot(path)).toEqual(before);
  });

  it.each(["[1,2]", "42", '"text"', "null"])(
    "returns an error naming the file when the top-level value is %s",
    async (content) => {
      const { call, path } = await setup(content);
      const before = snapshot(path);
      const result = await call();
      expect(result.isError).toBe(true);
      expect(text(result)).toContain(FILE);
      expect(text(result)).toContain("not an object");
      expect(snapshot(path)).toEqual(before);
    },
  );
});
