import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { resolveRepoRoot } from "./repo-root.ts";
import { DEFAULT_TOOLS } from "./server.ts";
import { connectFilteredHarness } from "./test-support/fixture-repo.ts";
import { connectHarness } from "./test-support/harness.ts";
import type { TestHarness } from "./test-support/harness.ts";

const root = resolveRepoRoot();

type Result = Awaited<ReturnType<TestHarness["call"]>>;

function text(result: Result): string {
  return (result.content as { type: string; text: string }[])[0]?.text ?? "";
}

function parse<T>(result: Result): T {
  expect(result.isError).not.toBe(true);
  return JSON.parse(text(result)) as T;
}

let real: TestHarness;

beforeAll(async () => {
  real = await connectHarness(DEFAULT_TOOLS, root);
});

afterAll(async () => {
  await real.close();
});

describe("default server", () => {
  it("lists all six tools", async () => {
    const { tools } = await real.client.listTools();
    expect(tools.map((tool) => tool.name)).toEqual([
      "list_events",
      "list_witnesses",
      "window",
      "target",
      "compare",
      "scoreboard",
    ]);
  });
});

describe("one example per tool on the real repository", () => {
  it("list_events includes iberia", async () => {
    const answer = parse<{ events: { id: string }[] }>(await real.call("list_events"));
    expect(answer.events.map((e) => e.id)).toContain("iberia");
  });

  it("list_witnesses includes ripe-atlas", async () => {
    const answer = parse<{ witnesses: { id: string }[] }>(await real.call("list_witnesses"));
    expect(answer.witnesses.map((w) => w.id)).toContain("ripe-atlas");
  });

  it("window answers measured bins for iberia, ES, ripe-atlas", async () => {
    const answer = parse<{
      kind: string;
      binCount: number;
      bins: unknown[];
      fact: { certainty: string; sourceId: string; creditLine: string };
    }>(await real.call("window", { event: "iberia", zone: "ES", witness: "ripe-atlas" }));
    expect(answer.kind).toBe("device");
    expect(answer.binCount).toBe(96);
    expect(answer.bins).toHaveLength(96);
    expect(answer.fact.certainty).toBe("measured");
    expect(answer.fact.sourceId).toBe("ripe-atlas");
    expect(answer.fact.creditLine.length).toBeGreaterThan(0);
  });

  it("target answers reference values for iberia", async () => {
    const answer = parse<{
      status: string;
      values: { certainty: string }[];
    }>(await real.call("target", { event: "iberia" }));
    expect(answer.status).toBe("ok");
    expect(answer.values.length).toBeGreaterThan(0);
    expect(answer.values.every((v) => v.certainty === "reference")).toBe(true);
  });
});

describe("not-built-yet answers on the real repository state", () => {
  it("compare answers ok with the built engine", async () => {
    const result = await real.call("compare", { event: "iberia", statistic: "peakShare" });
    expect(result.isError).not.toBe(true);
    const answer = parse<{
      status: string;
      comparisons: { zone: string; certainty: string; pass: boolean }[];
    }>(result);
    expect(answer.status).toBe("ok");
    expect(answer.comparisons.map((c) => c.zone)).toEqual(["ES", "PT"]);
    for (const c of answer.comparisons) {
      expect(c.certainty).toBe("reference");
      expect(c.pass).toBe(true);
    }
  });

  it("scoreboard answers from the real file when `npm run validate` has written it", async () => {
    const result = await real.call("scoreboard");
    expect(result.isError).not.toBe(true);
    const answer = parse<{ status: string; headline?: unknown }>(result);
    if (!existsSync(join(root, "validation", "scoreboard.json"))) {
      expect(answer.status).toBe("not-built-yet");
      return;
    }
    const file = JSON.parse(
      readFileSync(join(root, "validation", "scoreboard.json"), "utf8"),
    ) as Record<string, unknown>;
    if (Object.hasOwn(file, "headline")) {
      expect(answer).toEqual({ status: "ok", headline: file["headline"] });
    } else {
      expect(answer.status).toBe("no-headline");
    }
  });
});

describe("scoreboard states on a filtered repository", () => {
  it("answers not-built-yet as a normal answer while the file is absent", async () => {
    const harness = await connectFilteredHarness({ hideScoreboard: true }, DEFAULT_TOOLS);
    try {
      const result = await harness.call("scoreboard");
      expect(result.isError).not.toBe(true);
      expect(parse<{ status: string }>(result).status).toBe("not-built-yet");
    } finally {
      await harness.close();
    }
  });

  it("answers ok with the headline exactly as the file holds it", async () => {
    const harness = await connectFilteredHarness({ hideScoreboard: true }, DEFAULT_TOOLS);
    try {
      const headline = { detected: 7, of: 9, note: ["a", { b: null }] };
      harness.repo.writeFile("validation/scoreboard.json", JSON.stringify({ headline, other: 1 }));
      const result = await harness.call("scoreboard");
      expect(result.isError).not.toBe(true);
      expect(parse<{ status: string; headline: unknown }>(result)).toEqual({
        status: "ok",
        headline,
      });
    } finally {
      await harness.close();
    }
  });

  it("answers no-headline with the top-level keys as a normal answer", async () => {
    const harness = await connectFilteredHarness({ hideScoreboard: true }, DEFAULT_TOOLS);
    try {
      harness.repo.writeFile("validation/scoreboard.json", JSON.stringify({ rows: [], meta: {} }));
      const result = await harness.call("scoreboard");
      expect(result.isError).not.toBe(true);
      expect(parse<{ status: string; keys: string[] }>(result)).toEqual({
        status: "no-headline",
        keys: ["rows", "meta"],
      });
    } finally {
      await harness.close();
    }
  });
});

describe("window on a witness without fixtures", () => {
  it("answers fixtures-absent for ioda and names the fetch script", async () => {
    const harness = await connectFilteredHarness({ hideFixtures: ["ioda"] }, DEFAULT_TOOLS);
    try {
      const result = await harness.call("window", {
        event: "iberia",
        zone: "ES",
        witness: "ioda",
      });
      expect(result.isError).not.toBe(true);
      const answer = parse<{ status: string; hint: string }>(result);
      expect(answer.status).toBe("fixtures-absent");
      expect(answer.hint).toContain("npm run fixtures:fetch");
    } finally {
      await harness.close();
    }
  });
});

describe("error messages end to end", () => {
  it("names an unknown event and lists the valid ones", async () => {
    const result = await real.call("window", { event: "nope", zone: "ES", witness: "ripe-atlas" });
    expect(result.isError).toBe(true);
    expect(text(result)).toMatch(/^Unknown event "nope"\. Valid events: .*iberia/);
  });

  it("names an unknown witness and lists the valid ones", async () => {
    const result = await real.call("window", { event: "iberia", zone: "ES", witness: "nope" });
    expect(result.isError).toBe(true);
    expect(text(result)).toMatch(/^Unknown witness "nope"\. Valid witnesses: .*ripe-atlas/);
  });

  it("names an unknown zone and lists the valid ones", async () => {
    const result = await real.call("window", {
      event: "iberia",
      zone: "ZZ",
      witness: "ripe-atlas",
    });
    expect(result.isError).toBe(true);
    expect(text(result)).toMatch(/^Unknown zone "ZZ" for this event\. Valid zones: .*ES/);
  });

  it("rejects a week offset outside 0 to 3", async () => {
    const result = await real.call("window", {
      event: "iberia",
      zone: "ES",
      witness: "ripe-atlas",
      weekOffset: 4,
    });
    expect(result.isError).toBe(true);
    expect(text(result)).toBe("Invalid weekOffset 4: must be an integer from 0 to 3.");
  });

  it("never puts the repository path in an error", async () => {
    const result = await real.call("window", { event: "nope", zone: "ES", witness: "ripe-atlas" });
    expect(text(result)).not.toContain(root);
  });
});
