import { gzipSync } from "node:zlib";
import { afterEach, describe, expect, it } from "vitest";
import { REAL_ROOT, recordedEvent, runHook, tempRepo } from "./testkit.mjs";

// Every forbidden value is assembled at run time so this file is itself publishable.
const home = ["", "Users", "jane", "project"].join("/");
const mail = ["jane", "example.com"].join("@");
const token = ["ghp", "a".repeat(36)].join("_");
const ioda = JSON.stringify({
  data: [[{ datasource: "ping-slash24", from: 1, step: 600, values: [1] }]],
});
const ripestat = JSON.stringify({ data: { stats: [{ v4_prefixes_ris: 15908 }] } });

let repo;
afterEach(() => repo?.dispose());

const run = (files) => {
  repo = tempRepo(files);
  return runHook("publishable.mjs", {
    root: repo.root,
    stdin: recordedEvent("stop", repo.root),
  });
};

describe("publishable", () => {
  it("passes a clean repository, allowing noreply@…invalid", () => {
    const result = run({ "a.md": "hello\n", "b.txt": "Author: noreply@flatline.invalid\n" });
    expect(result).toMatchObject({ code: 0, stderr: "" });
  });

  it.each([
    ["IODA payload", "x.json", ioda],
    ["RIPEstat payload", "y.json", ripestat],
    ["absolute home path", "z.md", `see ${home}/file`],
    ["e-mail address", "w.md", `write to ${mail}`],
    ["key or token", "v.env.txt", `GH=${token}`],
    ["key or token", "u.txt", `api_key = "${"A1b2".repeat(8)}"`],
  ])("flags %s and names the file, not its content", (rule, path, content) => {
    const result = run({ "ok.md": "fine\n", [path]: content });
    expect(result.code).toBe(1);
    expect(result.stderr).toContain(`${path}: ${rule}`);
    expect(result.stderr).not.toContain("ok.md");
    expect(result.stderr).not.toContain(token);
    expect(result.stderr).not.toContain(mail);
  });

  it("looks inside gzip files, as the committed fixtures are gzip", () => {
    repo = tempRepo();
    repo.write("fixtures/x/data.json.gz", gzipSync(ioda));
    const result = runHook("publishable.mjs", {
      root: repo.root,
      stdin: recordedEvent("stop", repo.root),
    });
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("data.json.gz: IODA payload");
  });

  it("flags any file in the IODA and RIPEstat fixture folders except README.md", () => {
    const result = run({
      "fixtures/ioda/README.md": "notes\n",
      "fixtures/ioda/ES.json": "{}",
      "fixtures/ripestat/ES.json": "{}",
    });
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("fixtures/ioda/ES.json");
    expect(result.stderr).toContain("fixtures/ripestat/ES.json");
    expect(result.stderr).not.toContain("README.md");
  });

  it("skips files that git ignores, since git will not commit them", () => {
    const result = run({
      ".gitignore": "fixtures/ioda/*\n.cache/\n",
      "fixtures/ioda/ES.json": ioda,
    });
    expect(result.code).toBe(0);
  });

  it("scans untracked and staged files alike", () => {
    repo = tempRepo({ "staged.md": `at ${home}/x` });
    repo.git("add", "staged.md");
    repo.write("untracked.md", `at ${home}/y`);
    const result = runHook("publishable.mjs", {
      root: repo.root,
      stdin: recordedEvent("stop", repo.root),
    });
    expect(result.stderr).toContain("staged.md");
    expect(result.stderr).toContain("untracked.md");
  });

  it("still catches a file changed after a clean run, gzip included", () => {
    repo = tempRepo({ "a.md": "fine\n" });
    repo.write("fixtures/x/data.json.gz", gzipSync("{}"));
    const hook = () =>
      runHook("publishable.mjs", { root: repo.root, stdin: recordedEvent("stop", repo.root) });
    expect(hook().code).toBe(0);
    repo.write("fixtures/x/data.json.gz", gzipSync(ioda));
    repo.write("b.md", `at ${home}/z`);
    const result = hook();
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("data.json.gz: IODA payload");
    expect(result.stderr).toContain("b.md: absolute home path");
    expect(result.stderr).not.toContain("a.md");
  });

  it("passes on this repository as it stands", () => {
    expect(
      runHook("publishable.mjs", { root: REAL_ROOT, stdin: recordedEvent("stop", REAL_ROOT) }),
    ).toMatchObject({ code: 0, stderr: "" });
  });

  it("finishes in under two seconds on this repository", () => {
    const start = performance.now();
    runHook("publishable.mjs", { root: REAL_ROOT, stdin: recordedEvent("stop", REAL_ROOT) });
    expect(performance.now() - start).toBeLessThan(2000);
  });
});
