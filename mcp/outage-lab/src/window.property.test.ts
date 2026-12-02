import fc from "fast-check";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { resolveRepoRoot } from "./repo-root.ts";
import type { TestHarness } from "./test-support/harness.ts";
import { connectHarness } from "./test-support/harness.ts";
import { windowTool } from "./window-tool.ts";

const root = resolveRepoRoot();

let harness: TestHarness;

beforeAll(async () => {
  harness = await connectHarness([windowTool], root);
});

afterAll(async () => {
  await harness.close();
});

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
const weekArb = fc.oneof(fc.integer({ min: 0, max: 3 }), fc.integer({ min: -5, max: 10 }));
const firstBinArb = fc.option(
  fc.oneof(fc.integer({ min: 0, max: 96 }), fc.integer({ min: -50, max: 500 })),
  { nil: undefined },
);
const binCountArb = fc.option(
  fc.oneof(fc.integer({ min: 1, max: 96 }), fc.integer({ min: -10, max: 1000 })),
  { nil: undefined },
);

function textOf(result: Awaited<ReturnType<TestHarness["call"]>>): string {
  const content = result.content as { type: string; text: string }[];
  return content[0]?.text ?? "";
}

// Feature: outage-lab, Property 2: a window answer never exceeds 96 bins, and an over-limit
// request is rejected by name.
// **Validates: Requirements 4.2, 4.3, 4.4, 10.6**
describe("window bin limit", () => {
  it("never returns more than 96 bins, and rejects binCount over 96 by name", async () => {
    await fc.assert(
      fc.asyncProperty(
        eventArb,
        zoneArb,
        witnessArb,
        weekArb,
        firstBinArb,
        binCountArb,
        async (event, zone, witness, weekOffset, firstBin, binCount) => {
          const args: Record<string, unknown> = { event, zone, witness, weekOffset };
          if (firstBin !== undefined) args.firstBin = firstBin;
          if (binCount !== undefined) args.binCount = binCount;

          const result = await harness.call("window", args);
          const text = textOf(result);

          if (result.isError !== true) {
            const answer = JSON.parse(text) as { bins?: unknown[]; binCount?: number };
            if (answer.bins !== undefined) {
              expect(answer.bins.length).toBeLessThanOrEqual(96);
              expect(answer.binCount).toBe(answer.bins.length);
              if (binCount !== undefined) {
                expect(answer.bins.length).toBeLessThanOrEqual(binCount);
              }
            }
          }

          const otherArgsValid =
            weekOffset >= 0 && weekOffset <= 3 && (firstBin === undefined || firstBin >= 0);
          if (binCount !== undefined && binCount > 96 && otherArgsValid) {
            expect(result.isError).toBe(true);
            expect(text).toContain("Too many bins");
            expect(text).toContain("96");
          }
        },
      ),
      { numRuns: 100 },
    );
  }, 60_000);
});
