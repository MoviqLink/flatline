import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { resolveRepoRoot } from "./repo-root.ts";
import { targetTool } from "./target-tool.ts";
import type { TestHarness } from "./test-support/harness.ts";
import { connectHarness } from "./test-support/harness.ts";

const root = resolveRepoRoot();

interface TargetValue {
  zone: string | null;
  statistic: string;
  value: unknown;
  kind: string;
  tolerance: number;
  certainty: string;
  source: string;
  methodSection: string | null;
}

interface TargetOk {
  status: "ok";
  event: string;
  statistic: string | null;
  values: TargetValue[];
  methodSections: { title: string }[];
}

interface NoReference {
  status: "no-reference";
  events: string[];
  statistics: string[];
}

type Result = Awaited<ReturnType<TestHarness["call"]>>;

function text(result: Result): string {
  return (result.content as { type: string; text: string }[])[0]?.text ?? "";
}

function parse<T>(result: Result): T {
  expect(result.isError).not.toBe(true);
  return JSON.parse(text(result)) as T;
}

let harness: TestHarness;

beforeAll(async () => {
  harness = await connectHarness([targetTool], root);
});

afterAll(async () => {
  await harness.close();
});

describe("target", () => {
  it("returns the ES and PT blocks of iberia as reference values with a section title", async () => {
    const answer = parse<TargetOk>(await harness.call("target", { event: "iberia" }));
    expect(answer.status).toBe("ok");
    expect(answer.event).toBe("iberia");
    const zones = new Set(answer.values.map((v) => v.zone));
    expect(zones.has("ES")).toBe(true);
    expect(zones.has("PT")).toBe(true);
    for (const value of answer.values) expect(value.certainty).toBe("reference");
    expect(answer.methodSections.length).toBeGreaterThan(0);
    expect(answer.methodSections.map((s) => s.title)).toContain("Probe statistic (RIPE Atlas)");
  });

  it("matches the committed reference file and states tolerance and source", async () => {
    const expected = JSON.parse(readFileSync(join(root, "reference", "expected.json"), "utf8")) as {
      events: { id: string; zones: { country: string; peakDisconnected20min: number }[] }[];
    };
    const spain = expected.events
      .find((e) => e.id === "iberia")
      ?.zones.find((z) => z.country === "ES");
    const answer = parse<TargetOk>(
      await harness.call("target", { event: "iberia", statistic: "peakDisconnected20min" }),
    );
    const es = answer.values.find((v) => v.zone === "ES");
    expect(es?.value).toBe(spain?.peakDisconnected20min);
    expect(es?.kind).toBe("count");
    expect(es?.tolerance).toBe(0);
    expect(es?.source).toBe("reference/expected.json");
    expect(es?.methodSection).toBe("Probe statistic (RIPE Atlas)");
  });

  it("states tolerance 0.02 for a ratio", async () => {
    const answer = parse<TargetOk>(
      await harness.call("target", { event: "iberia", statistic: "peakShare" }),
    );
    expect(answer.values.length).toBeGreaterThan(0);
    for (const value of answer.values) {
      expect(value.kind).toBe("number");
      expect(value.tolerance).toBe(0.02);
    }
  });

  it("narrows the answer to one statistic", async () => {
    const all = parse<TargetOk>(await harness.call("target", { event: "iberia" }));
    const one = parse<TargetOk>(
      await harness.call("target", { event: "iberia", statistic: "peakShare" }),
    );
    expect(one.statistic).toBe("peakShare");
    expect(one.values.length).toBeLessThan(all.values.length);
    for (const value of one.values) expect(value.statistic).toBe("peakShare");
    expect(one.methodSections.map((s) => s.title)).toEqual(["Probe statistic (RIPE Atlas)"]);
  });

  it("returns no-reference with the valid lists for an unknown statistic of a known event", async () => {
    const result = await harness.call("target", { event: "iberia", statistic: "nope" });
    const answer = parse<NoReference>(result);
    expect(answer.status).toBe("no-reference");
    expect(answer.events).toContain("iberia");
    expect(answer.statistics).toContain("peakShare");
    expect(answer.statistics).not.toContain("nope");
  });

  it("returns the invalid-event error, listing valid ids, for an unknown event", async () => {
    const result = await harness.call("target", { event: "atlantis" });
    expect(result.isError).toBe(true);
    const message = text(result);
    expect(message).toContain('Unknown event "atlantis"');
    expect(message).toContain("iberia");
    expect(message).toContain("panama");
  });

  it("returns the invalid-event error even when a statistic is given", async () => {
    const result = await harness.call("target", { event: "atlantis", statistic: "peakShare" });
    expect(result.isError).toBe(true);
    expect(text(result)).toContain('Unknown event "atlantis"');
  });

  it("names the missing argument when the event is absent", async () => {
    const result = await harness.call("target", {});
    expect(result.isError).toBe(true);
    expect(text(result)).toContain("event");
  });

  it("never includes the local absolute path", async () => {
    const ok = text(await harness.call("target", { event: "iberia" }));
    const bad = text(await harness.call("target", { event: "atlantis" }));
    expect(ok).not.toContain(root);
    expect(bad).not.toContain(root);
  });
});
