import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { resolveRepoRoot } from "./repo-root.ts";
import { DEFAULT_TOOLS } from "./server.ts";
import type { TestHarness } from "./test-support/harness.ts";
import { connectHarness } from "./test-support/harness.ts";

const root = resolveRepoRoot();

let harness: TestHarness;

beforeAll(async () => {
  harness = await connectHarness(DEFAULT_TOOLS, root);
});

afterAll(async () => {
  await harness.close();
});

const TOOL_NAMES = [
  "list_events",
  "list_witnesses",
  "window",
  "target",
  "compare",
  "scoreboard",
] as const;

const eventArb = fc.oneof(
  fc.constantFrom("iberia", "argentina", "balcanes"),
  fc.string({ maxLength: 12 }),
);
const zoneArb = fc.oneof(
  fc.constantFrom("ES", "PT", "AR", "AL", "BA", "HR", "ME", "ES-MD"),
  fc.string({ maxLength: 6 }),
);
const witnessArb = fc.oneof(
  fc.constantFrom(
    "ripe-atlas",
    "ioda",
    "ripestat",
    "sensor-community",
    "wspr",
    "energy-charts",
    "ree",
  ),
  fc.string({ maxLength: 12 }),
);
const statisticArb = fc.oneof(
  fc.constantFrom("peakShare", "peakDisconnected20min", "minOverNormal", "silentShare"),
  fc.string({ maxLength: 12 }),
);

/** Any JSON value, so a field may carry the wrong type. */
const anyValueArb = fc.jsonValue({ maxDepth: 2 });
const maybeWrong = (valid: fc.Arbitrary<unknown>): fc.Arbitrary<unknown> =>
  fc.oneof({ arbitrary: valid, weight: 3 }, { arbitrary: anyValueArb, weight: 1 });

const extraArb = fc.dictionary(fc.string({ maxLength: 8 }), anyValueArb, { maxKeys: 3 });

const callArb: fc.Arbitrary<{ name: string; args: Record<string, unknown> }> = fc.oneof(
  fc.record({
    name: fc.constantFrom("list_events", "list_witnesses", "scoreboard"),
    args: extraArb,
  }),
  fc.record({
    name: fc.constant("window"),
    args: fc
      .record(
        {
          event: maybeWrong(eventArb),
          zone: maybeWrong(zoneArb),
          witness: maybeWrong(witnessArb),
          weekOffset: maybeWrong(fc.integer({ min: -5, max: 10 })),
          firstBin: maybeWrong(fc.integer({ min: -50, max: 500 })),
          binCount: maybeWrong(fc.integer({ min: -10, max: 1000 })),
        },
        { requiredKeys: [] },
      )
      .chain((base) => extraArb.map((extra) => ({ ...extra, ...base }))),
  }),
  fc.record({
    name: fc.constant("target"),
    args: fc
      .record(
        { event: maybeWrong(eventArb), statistic: maybeWrong(statisticArb) },
        { requiredKeys: [] },
      )
      .chain((base) => extraArb.map((extra) => ({ ...extra, ...base }))),
  }),
  fc.record({
    name: fc.constant("compare"),
    args: fc
      .record(
        { event: maybeWrong(eventArb), statistic: maybeWrong(statisticArb) },
        { requiredKeys: [] },
      )
      .chain((base) => extraArb.map((extra) => ({ ...extra, ...base }))),
  }),
);

// Feature: outage-lab, Property 1: no tool call ever throws or rejects.
// **Validates: Requirements 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.8, 10.5**
describe("tool calls never throw", () => {
  it("lists all six default tools", async () => {
    const listed = await harness.client.listTools();
    expect(listed.tools.map((tool) => tool.name).sort()).toEqual([...TOOL_NAMES].sort());
  });

  it("every call through the in-memory transport resolves with a result", async () => {
    await fc.assert(
      fc.asyncProperty(callArb, async ({ name, args }) => {
        const result = await harness.call(name, args);
        expect(result).toBeDefined();
        expect(Array.isArray(result.content)).toBe(true);
        const content = result.content as { type: string; text?: string }[];
        expect(content.length).toBeGreaterThan(0);
        expect(content[0]?.type).toBe("text");
        expect(typeof content[0]?.text).toBe("string");
      }),
      { numRuns: 150 },
    );
  }, 90_000);

  it("covers each of the six tools with a call that resolves", async () => {
    for (const name of TOOL_NAMES) {
      const result = await harness.call(name, {
        event: 1,
        zone: null,
        witness: [],
        weekOffset: "x",
      });
      expect(Array.isArray(result.content)).toBe(true);
    }
  });
});
