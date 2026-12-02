import { join, resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { diagnostic } from "./diagnostics.ts";
import {
  corruptFixture,
  invalidArgument,
  invalidEventId,
  invalidWeekOffset,
  invalidWitnessId,
  invalidZone,
  toRepoRelative,
  tooManyBins,
} from "./errors.ts";
import { resolveRepoRoot } from "./repo-root.ts";

function text(error: { isError: true; content: [{ type: "text"; text: string }] }): string {
  return error.content[0].text;
}

describe("error builders", () => {
  it("marks every error with isError and one text block", () => {
    const e = invalidEventId("x", ["iberia"]);
    expect(e.isError).toBe(true);
    expect(e.content).toHaveLength(1);
    expect(e.content[0].type).toBe("text");
  });

  it("pins the wording of invalidEventId", () => {
    expect(text(invalidEventId("nope", ["iberia", "balcanes"]))).toBe(
      'Unknown event "nope". Valid events: iberia, balcanes.',
    );
  });

  it("pins the wording of invalidWitnessId", () => {
    expect(text(invalidWitnessId("radar", ["ioda", "wspr"]))).toBe(
      'Unknown witness "radar". Valid witnesses: ioda, wspr.',
    );
  });

  it("pins the wording of invalidZone", () => {
    expect(text(invalidZone("XX", ["ES", "PT"]))).toBe(
      'Unknown zone "XX" for this event. Valid zones: ES, PT.',
    );
  });

  it("says none when the valid list is empty", () => {
    expect(text(invalidZone("XX", []))).toBe(
      'Unknown zone "XX" for this event. Valid zones: none.',
    );
  });

  it("pins the wording of invalidWeekOffset", () => {
    expect(text(invalidWeekOffset(4))).toBe(
      "Invalid weekOffset 4: must be an integer from 0 to 3.",
    );
    expect(text(invalidWeekOffset("1"))).toBe(
      'Invalid weekOffset "1": must be an integer from 0 to 3.',
    );
  });

  it("pins the wording of invalidArgument", () => {
    expect(text(invalidArgument("binCount", "must be positive"))).toBe(
      'Invalid argument "binCount": must be positive.',
    );
  });

  it("pins the wording of tooManyBins", () => {
    expect(text(tooManyBins(97))).toBe("Too many bins: limit is 96, 97 requested.");
  });

  it("pins the wording of corruptFixture", () => {
    expect(text(corruptFixture("fixtures/wspr/iberia/reports.json.gz", "not valid JSON"))).toBe(
      "Corrupt or unexpected file fixtures/wspr/iberia/reports.json.gz: not valid JSON.",
    );
  });
});

describe("toRepoRelative", () => {
  const root = resolve("/tmp/flatline-root");

  it("turns an absolute path inside the repository into a relative one", () => {
    const rel = toRepoRelative(join(root, "fixtures", "ioda", "a.json"), root);
    expect(rel).toBe("fixtures/ioda/a.json");
  });

  it("keeps a relative path relative", () => {
    expect(toRepoRelative("validation/scoreboard.json", root)).toBe("validation/scoreboard.json");
  });

  it("reduces a path outside the repository to its last segment", () => {
    const rel = toRepoRelative("/etc/secret/file.json", root);
    expect(rel).toBe("file.json");
  });

  it("reduces the parent directory itself to a bare segment", () => {
    const rel = toRepoRelative(resolve(root, ".."), root);
    expect(rel.startsWith("/")).toBe(false);
  });

  it("never returns an absolute path", () => {
    const inputs = [
      join(root, "a", "b.json"),
      root,
      "/etc/passwd",
      resolve(root, "..", "x", "y"),
      "rel/path.json",
    ];
    for (const input of inputs) {
      const rel = toRepoRelative(input, root);
      expect(rel.startsWith("/")).toBe(false);
      expect(rel).not.toContain(root);
    }
  });
});

describe("resolveRepoRoot", () => {
  it("returns the override resolved to an absolute path", () => {
    expect(resolveRepoRoot("/tmp/some-root")).toBe(resolve("/tmp/some-root"));
  });

  it("finds the repository root that declares workspaces", () => {
    const root = resolveRepoRoot();
    expect(resolve(root)).toBe(root);
  });
});

describe("diagnostic", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("writes to standard error and never to standard output", () => {
    const out = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    const err = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
    diagnostic("hello");
    expect(out).not.toHaveBeenCalled();
    expect(err).toHaveBeenCalledWith("[outage-lab] hello\n");
  });
});
