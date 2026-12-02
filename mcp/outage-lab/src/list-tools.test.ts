import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { listEventsTool, listWitnessesTool } from "./list-tools.ts";
import { WITNESS_REGISTRY } from "./registry-view.ts";
import { resolveRepoRoot } from "./repo-root.ts";
import type { TestHarness } from "./test-support/harness.ts";
import { connectHarness } from "./test-support/harness.ts";

const root = resolveRepoRoot();

interface EventAnswer {
  id: string;
  onset: string;
  countries: string[];
  fixtures: { zone: string; witnesses: string[] }[];
}

interface WitnessAnswer {
  id: string;
  kind: string;
  families: string[];
  maxAgeSeconds: number;
  storable: boolean;
  creditLine: string;
  fixtures?: "present" | "absent";
}

function parse<T>(result: Awaited<ReturnType<TestHarness["call"]>>): T {
  expect(result.isError).not.toBe(true);
  const content = result.content as { type: string; text: string }[];
  return JSON.parse(content[0]?.text ?? "null") as T;
}

/** True when the folder holds at least one file other than the README. */
function hasPayloads(witnessId: string): boolean {
  const dir = join(root, "fixtures", witnessId);
  if (!existsSync(dir)) return false;
  const walk = (path: string): boolean =>
    readdirSync(path, { withFileTypes: true }).some((entry) =>
      entry.isDirectory() ? walk(join(path, entry.name)) : entry.name !== "README.md",
    );
  return walk(dir);
}

let harness: TestHarness;

beforeAll(async () => {
  harness = await connectHarness([listEventsTool, listWitnessesTool], root);
});

afterAll(async () => {
  await harness.close();
});

describe("list_events", () => {
  it("lists iberia with onset, countries and ripe-atlas fixtures", async () => {
    const { events } = parse<{ events: EventAnswer[] }>(await harness.call("list_events"));
    const iberia = events.find((event) => event.id === "iberia");
    expect(iberia).toBeDefined();
    expect(iberia?.onset).toBe("2025-04-28T10:33:00.000Z");
    expect(iberia?.countries).toEqual(["ES", "PT"]);
    const zones = iberia?.fixtures.map((f) => f.zone) ?? [];
    expect(zones).toContain("ES");
    const spain = iberia?.fixtures.find((f) => f.zone === "ES");
    expect(spain?.witnesses).toContain("ripe-atlas");
  });

  it("only names registry witnesses and zones of the event", async () => {
    const { events } = parse<{ events: EventAnswer[] }>(await harness.call("list_events"));
    const ids = new Set(WITNESS_REGISTRY.map((w) => w.id as string));
    for (const event of events) {
      for (const entry of event.fixtures) {
        expect(event.countries).toContain(entry.zone);
        for (const witness of entry.witnesses) expect(ids.has(witness)).toBe(true);
      }
    }
  });
});

describe("list_witnesses", () => {
  it("lists all seven registry ids with kind, max age, storable flag and credit line", async () => {
    const { witnesses } = parse<{ witnesses: WitnessAnswer[] }>(
      await harness.call("list_witnesses"),
    );
    expect(WITNESS_REGISTRY).toHaveLength(7);
    expect(witnesses.map((w) => w.id).sort()).toEqual(WITNESS_REGISTRY.map((w) => w.id).sort());
    for (const entry of WITNESS_REGISTRY) {
      const answer = witnesses.find((w) => w.id === entry.id);
      expect(answer?.kind).toBe(entry.kind);
      expect(answer?.maxAgeSeconds).toBe(entry.maxAgeSeconds);
      expect(answer?.storable).toBe(entry.storable);
      expect(answer?.creditLine).toBe(entry.creditLine);
      expect(answer?.creditLine.length).toBeGreaterThan(0);
    }
  });

  it("flags ioda and ripestat fixtures to match the files found locally", async () => {
    const { witnesses } = parse<{ witnesses: WitnessAnswer[] }>(
      await harness.call("list_witnesses"),
    );
    for (const id of ["ioda", "ripestat"]) {
      const answer = witnesses.find((w) => w.id === id);
      expect(answer?.storable).toBe(false);
      expect(answer?.fixtures).toBe(hasPayloads(id) ? "present" : "absent");
    }
  });

  it("gives no fixtures flag to storable witnesses", async () => {
    const { witnesses } = parse<{ witnesses: WitnessAnswer[] }>(
      await harness.call("list_witnesses"),
    );
    for (const answer of witnesses.filter((w) => w.storable)) {
      expect(answer.fixtures).toBeUndefined();
    }
  });
});
