import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { compareTool, compareValues } from "./compare-tool.ts";
import type { EngineStatisticValue } from "./compare-tool.ts";
import { resolveRepoRoot } from "./repo-root.ts";
import type { TestHarness } from "./test-support/harness.ts";
import { connectHarness } from "./test-support/harness.ts";

const root = resolveRepoRoot();

type Result = Awaited<ReturnType<TestHarness["call"]>>;

interface Comparison {
  zone: string | null;
  statistic: string;
  pass?: boolean;
  tolerance?: number;
  absoluteDifference?: number | null;
  targetValue?: unknown;
  certainty?: string;
  reason?: string;
}

function text(result: Result): string {
  return (result.content as { type: string; text: string }[])[0]?.text ?? "";
}

function parse<T>(result: Result): T {
  expect(result.isError).not.toBe(true);
  return JSON.parse(text(result)) as T;
}

let harness: TestHarness;

beforeAll(async () => {
  harness = await connectHarness([compareTool], root);
});

afterAll(async () => {
  await harness.close();
});

afterEach(() => {
  vi.doUnmock("@flatline/engine");
  vi.resetModules();
});

/** Makes the engine export `engineStatisticsFor` answer from a table, for one test. */
function fakeEngine(values: Record<string, EngineStatisticValue | undefined>): void {
  vi.doMock("@flatline/engine", () => ({
    engineStatisticsFor: (_event: string, statistic: string) => values[statistic],
  }));
}

async function compareOne(statistic: string): Promise<Comparison> {
  const answer = parse<{ status: string; comparisons: Comparison[] }>(
    await harness.call("compare", { event: "iberia", statistic }),
  );
  expect(answer.status).toBe("ok");
  expect(answer.comparisons).toHaveLength(1);
  return answer.comparisons[0] as Comparison;
}

describe("compare with the real repository", () => {
  it("answers ok with the real engine export, and every iberia peakShare passes", async () => {
    const answer = parse<{ status: string; comparisons: Comparison[] }>(
      await harness.call("compare", { event: "iberia", statistic: "peakShare" }),
    );
    expect(answer.status).toBe("ok");
    expect(answer.comparisons.map((c) => c.zone)).toEqual(["ES", "PT"]);
    expect(answer.comparisons.every((c) => c.pass === true)).toBe(true);
  });

  it("rejects an unknown event with an error that lists the valid events", async () => {
    const result = await harness.call("compare", { event: "atlantis", statistic: "peakShare" });
    expect(result.isError).toBe(true);
    expect(text(result)).toContain("atlantis");
    expect(text(result)).toContain("iberia");
  });

  it("rejects an unknown statistic with an error that lists the valid ones", async () => {
    const result = await harness.call("compare", { event: "iberia", statistic: "nonsense" });
    expect(result.isError).toBe(true);
    expect(text(result)).toContain("nonsense");
    expect(text(result)).toContain("ES.peakShare");
  });
});

describe("compare with a fake engine", () => {
  it("answers not-built-yet without an error flag while the engine has no engineStatisticsFor", async () => {
    // An explicit undefined: Vitest throws on a key that a mock factory does not define.
    vi.doMock("@flatline/engine", () => ({ engineStatisticsFor: undefined }));
    const result = await harness.call("compare", { event: "iberia", statistic: "peakShare" });
    expect(result.isError).not.toBe(true);
    const answer = JSON.parse(text(result)) as { status: string; reason: string };
    expect(answer.status).toBe("not-built-yet");
    expect(answer.reason).toContain("engineStatisticsFor");
  });

  it("passes a ratio inside 0.02 and reports the difference and tolerance", async () => {
    fakeEngine({ "ES.peakShare": { kind: "number", value: 0.74 } });
    const c = await compareOne("ES.peakShare");
    expect(c.pass).toBe(true);
    expect(c.tolerance).toBe(0.02);
    expect(c.targetValue).toBe(0.724);
    expect(c.absoluteDifference).toBeCloseTo(0.016, 10);
    expect(c.certainty).toBe("reference");
  });

  it("fails a ratio outside 0.02", async () => {
    fakeEngine({ "ES.peakShare": { kind: "number", value: 0.75 } });
    const c = await compareOne("ES.peakShare");
    expect(c.pass).toBe(false);
    expect(c.absoluteDifference).toBeCloseTo(0.026, 10);
  });

  it("requires a count to match exactly", async () => {
    fakeEngine({ "ES.peakDisconnected20min": { kind: "count", value: 143 } });
    const off = await compareOne("ES.peakDisconnected20min");
    expect(off.pass).toBe(false);
    expect(off.tolerance).toBe(0);

    fakeEngine({ "ES.peakDisconnected20min": { kind: "count", value: 142 } });
    expect((await compareOne("ES.peakDisconnected20min")).pass).toBe(true);
  });

  it("accepts a window start in epoch seconds and compares it exactly", async () => {
    const onset = Date.parse("2025-04-28T10:33:00Z") / 1000;
    fakeEngine({ "ES.peakWindowStartUtc": { kind: "windowStart", value: onset } });
    expect((await compareOne("ES.peakWindowStartUtc")).pass).toBe(true);

    fakeEngine({ "ES.peakWindowStartUtc": { kind: "windowStart", value: onset + 300 } });
    expect((await compareOne("ES.peakWindowStartUtc")).pass).toBe(false);
  });

  it("fails with a reason when the engine value is not finite", async () => {
    fakeEngine({ "ES.peakShare": { kind: "number", value: Number.NaN } });
    const c = await compareOne("ES.peakShare");
    expect(c.pass).toBe(false);
    expect(c.reason).toMatch(/finite/);
  });

  it("answers no-engine-value when the engine has nothing for the statistic", async () => {
    fakeEngine({});
    const answer = parse<{ status: string }>(
      await harness.call("compare", { event: "iberia", statistic: "ES.peakShare" }),
    );
    expect(answer.status).toBe("no-engine-value");
  });
});

describe("compareValues", () => {
  it("fails a list mismatch and passes an identical list", () => {
    expect(compareValues("list", { kind: "list", value: ["ES", "PT"] }, ["ES", "PT"]).pass).toBe(
      true,
    );
    const c = compareValues("list", { kind: "list", value: ["ES"] }, ["ES", "PT"]);
    expect(c.pass).toBe(false);
    expect(c.tolerance).toBe(0);
  });
});
