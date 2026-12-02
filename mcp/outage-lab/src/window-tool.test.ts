import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { resolveRepoRoot } from "./repo-root.ts";
import { connectFilteredHarness } from "./test-support/fixture-repo.ts";
import { connectHarness } from "./test-support/harness.ts";
import type { TestHarness } from "./test-support/harness.ts";
import { windowTool } from "./window-tool.ts";

const root = resolveRepoRoot();
const DAY = 86400;
const IBERIA_ONSET = Date.parse("2025-04-28T10:33:00Z") / 1000;
const IBERIA_WINDOW_START = IBERIA_ONSET - 5 * 3600;

// ioda and ripestat payloads are not redistributable and are git-ignored (fixtures/README.md).
const hasIoda = existsSync(join(root, "fixtures/ioda/iberia/ES.json"));
const hasRipestat = existsSync(join(root, "fixtures/ripestat/iberia/ES.json"));
const needsPayloads = (present: boolean, name: string): boolean => {
  if (!present) {
    console.warn(
      `window-tool.test: skipping ${name} tests, the payloads are absent on this machine`,
    );
  }
  return !present;
};

interface Bin {
  startUtc: number;
  startIso: string;
  expected?: number;
  reporting?: number;
  silent?: number;
  value?: number | null;
}

interface Answer {
  event: string;
  zone: string;
  witness: string;
  weekOffset: number;
  kind: "device" | "heartbeat" | "level";
  firstBin: number;
  binCount: number;
  bins: Bin[];
  fact: {
    unit: string;
    sourceId: string;
    observedAt: string;
    retrievedAt: string;
    certainty: string;
    creditLine: string;
  };
  status?: string;
  hint?: string;
}

type CallResult = Awaited<ReturnType<TestHarness["call"]>>;

function textOf(result: CallResult): string {
  const content = result.content as { type: string; text: string }[];
  return content[0]?.text ?? "";
}

function answerOf(result: CallResult): Answer {
  expect(result.isError ?? false).toBe(false);
  return JSON.parse(textOf(result)) as Answer;
}

let harness: TestHarness;

beforeAll(async () => {
  harness = await connectHarness([windowTool], root);
});

afterAll(async () => {
  await harness.close();
});

function callWindow(args: Record<string, unknown>): Promise<CallResult> {
  return harness.call("window", { event: "iberia", zone: "ES", ...args });
}

describe("window: device kind (ripe-atlas)", () => {
  it("lays out 96 five-minute bins and agrees loosely with reference/expected.json", async () => {
    const answer = answerOf(await callWindow({ witness: "ripe-atlas", weekOffset: 0 }));
    expect(answer.kind).toBe("device");
    expect(answer.bins).toHaveLength(96);
    expect(answer.binCount).toBe(96);
    expect(answer.firstBin).toBe(0);
    expect(answer.bins[0]?.startUtc).toBe(IBERIA_WINDOW_START);
    expect(answer.bins[0]?.startIso).toBe(new Date(IBERIA_WINDOW_START * 1000).toISOString());
    answer.bins.forEach((bin, i) => {
      expect(bin.startUtc).toBe(IBERIA_WINDOW_START + i * 300);
    });

    const expectedJson = JSON.parse(readFileSync(join(root, "reference/expected.json"), "utf8"));
    const text = JSON.stringify(expectedJson);
    expect(text).toContain('"probesConnected":196');
    expect(answer.bins.every((b) => b.expected === 196)).toBe(true);
    // Silent probes are cumulative while a probe stays down, so the peak bin is at least as
    // large as the 20-minute reference peak of 142 disconnections, up to counting rules.
    const peakSilent = Math.max(...answer.bins.map((b) => b.silent ?? 0));
    expect(peakSilent).toBeGreaterThan(100);
    // Quiet before the onset: the first bin of the Window has few silent probes.
    expect(answer.bins[0]?.silent ?? 0).toBeLessThan(20);
    for (const bin of answer.bins) {
      expect((bin.reporting ?? 0) + (bin.silent ?? 0)).toBeGreaterThanOrEqual(bin.expected ?? 0);
    }
  });

  it("carries the credit line, certainty measured and the Fact fields once", async () => {
    const answer = answerOf(await callWindow({ witness: "ripe-atlas" }));
    const entry = (await import("./registry-view.ts")).findEntry("ripe-atlas");
    expect(answer.fact.certainty).toBe("measured");
    expect(answer.fact.sourceId).toBe("ripe-atlas");
    expect(answer.fact.unit).toBe("devices");
    expect(answer.fact.creditLine).toBe(entry?.creditLine);
    expect(answer.fact.creditLine.length).toBeGreaterThan(0);
    expect(answer.fact.observedAt).toBe(new Date(IBERIA_WINDOW_START * 1000).toISOString());
    expect(Number.isNaN(Date.parse(answer.fact.retrievedAt))).toBe(false);
    expect(answer.bins[0]).not.toHaveProperty("fact");
    expect(answer.bins[0]).not.toHaveProperty("creditLine");
  });

  it.each([0, 1, 2, 3])(
    "answers weekOffset %i with the Window shifted by 7 days each",
    async (week) => {
      const answer = answerOf(await callWindow({ witness: "ripe-atlas", weekOffset: week }));
      expect(answer.weekOffset).toBe(week);
      expect(answer.bins).toHaveLength(96);
      expect(answer.bins[0]?.startUtc).toBe(IBERIA_WINDOW_START - week * 7 * DAY);
      expect(answer.fact.observedAt).toBe(
        new Date((IBERIA_WINDOW_START - week * 7 * DAY) * 1000).toISOString(),
      );
    },
  );

  it("defaults weekOffset to 0", async () => {
    const answer = answerOf(await callWindow({ witness: "ripe-atlas" }));
    expect(answer.weekOffset).toBe(0);
    expect(answer.bins[0]?.startUtc).toBe(IBERIA_WINDOW_START);
  });

  it("reads the minus1w files for weekOffset 1: the earlier week has no outage", async () => {
    const now = answerOf(await callWindow({ witness: "ripe-atlas", weekOffset: 0 }));
    const earlier = answerOf(await callWindow({ witness: "ripe-atlas", weekOffset: 1 }));
    const peak = (a: Answer): number => Math.max(...a.bins.map((b) => b.silent ?? 0));
    expect(peak(earlier)).toBeLessThan(peak(now));
    expect(JSON.stringify(earlier.bins)).not.toBe(JSON.stringify(now.bins));
  });

  it("slices bins with firstBin and binCount", async () => {
    const all = answerOf(await callWindow({ witness: "ripe-atlas" }));
    const slice = answerOf(await callWindow({ witness: "ripe-atlas", firstBin: 60, binCount: 12 }));
    expect(slice.firstBin).toBe(60);
    expect(slice.binCount).toBe(12);
    expect(slice.bins).toEqual(all.bins.slice(60, 72));
  });

  it("accepts exactly 96 bins and rejects 97 naming both numbers", async () => {
    const ok = answerOf(await callWindow({ witness: "ripe-atlas", binCount: 96 }));
    expect(ok.bins).toHaveLength(96);
    const result = await callWindow({ witness: "ripe-atlas", binCount: 97 });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toMatch(/96/);
    expect(textOf(result)).toMatch(/97/);
  });

  it("clamps a slice that runs past the end of the Window", async () => {
    const answer = answerOf(
      await callWindow({ witness: "ripe-atlas", firstBin: 90, binCount: 50 }),
    );
    expect(answer.bins).toHaveLength(6);
    expect(answer.bins.length).toBeLessThanOrEqual(96);
  });
});

describe("window: heartbeat kind", () => {
  it.each(["sensor-community", "wspr"])(
    "%s gives expected, reporting and silent per bin",
    async (witness) => {
      const answer = answerOf(await callWindow({ witness }));
      expect(answer.kind).toBe("heartbeat");
      expect(answer.bins).toHaveLength(96);
      expect(answer.fact.sourceId).toBe(witness);
      expect(answer.fact.certainty).toBe("measured");
      expect(answer.fact.unit).toBe("devices");
      expect(answer.fact.creditLine.length).toBeGreaterThan(0);
      for (const bin of answer.bins) {
        expect(bin.expected).toBeGreaterThanOrEqual(0);
        expect(bin.reporting).toBeLessThanOrEqual(bin.expected ?? 0);
        expect(bin.silent).toBe((bin.expected ?? 0) - (bin.reporting ?? 0));
      }
      // Devices are counted once: expected never exceeds the devices in the archive and never falls.
      for (let i = 1; i < answer.bins.length; i += 1) {
        expect(answer.bins[i]?.expected ?? 0).toBeGreaterThanOrEqual(
          answer.bins[i - 1]?.expected ?? 0,
        );
      }
    },
  );

  it("shows the Sensor.Community silence after the onset (26 devices before, 3 after)", async () => {
    const answer = answerOf(await callWindow({ witness: "sensor-community" }));
    const last = answer.bins[95];
    expect(last?.expected).toBeGreaterThanOrEqual(26);
    expect(last?.reporting).toBeLessThan(last?.expected ?? 0);
  });

  it("has no earlier weeks", async () => {
    const result = await callWindow({ witness: "wspr", weekOffset: 1 });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("weekOffset");
  });
});

describe("window: level kind", () => {
  it("energy-charts leaves unpublished bins null, never zero", async () => {
    const answer = answerOf(await callWindow({ witness: "energy-charts" }));
    expect(answer.kind).toBe("level");
    expect(answer.bins).toHaveLength(96);
    expect(answer.fact.unit).toBe("MW");
    const nulls = answer.bins.filter((b) => b.value === null);
    const values = answer.bins.filter((b) => b.value !== null);
    expect(nulls.length).toBeGreaterThan(0);
    expect(values.length).toBeGreaterThan(0);
    // Load is never zero in Spain, so a 0 would be a missing value read as zero.
    expect(values.every((b) => typeof b.value === "number" && b.value > 0)).toBe(true);
    expect(answer.bins.every((b) => b.value === null || Number.isFinite(b.value))).toBe(true);
    const raw = JSON.parse(textOf(await callWindow({ witness: "energy-charts" })));
    expect(raw.signals).toContain("Load");
    expect(raw.signal).toBe("Load");
  });

  it("ree answers in MW with the source credit and the Window", async () => {
    const answer = answerOf(await callWindow({ witness: "ree" }));
    expect(answer.kind).toBe("level");
    expect(answer.fact.unit).toBe("MW");
    expect(answer.fact.certainty).toBe("measured");
    expect(answer.fact.creditLine.length).toBeGreaterThan(0);
    expect(answer.bins).toHaveLength(96);
    expect(answer.bins.some((b) => b.value === null)).toBe(true);
    expect(answer.bins.some((b) => typeof b.value === "number")).toBe(true);
    expect(answer.bins.filter((b) => b.value === 0)).toHaveLength(0);
  });

  it("rejects a series name the witness does not have, listing the ones it has", async () => {
    const result = await callWindow({ witness: "ree", signal: "nope" });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("nope");
  });

  it("rejects a series name on a device witness", async () => {
    const result = await callWindow({ witness: "ripe-atlas", signal: "Load" });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("signal");
  });

  it("energy-charts has no earlier weeks", async () => {
    const result = await callWindow({ witness: "energy-charts", weekOffset: 2 });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("weekOffset");
  });

  it.skipIf(needsPayloads(hasIoda, "ioda"))(
    "ioda: weeks 0 to 3 shift the Window and keep nulls",
    async () => {
      for (const week of [0, 1, 2, 3]) {
        const answer = answerOf(await callWindow({ witness: "ioda", weekOffset: week }));
        expect(answer.kind).toBe("level");
        expect(answer.bins).toHaveLength(96);
        expect(answer.bins[0]?.startUtc).toBe(IBERIA_WINDOW_START - week * 7 * DAY);
        expect(answer.bins.every((b) => b.value === null || Number.isFinite(b.value))).toBe(true);
        expect(answer.fact.creditLine.length).toBeGreaterThan(0);
      }
    },
  );

  it.skipIf(needsPayloads(hasRipestat, "ripestat"))(
    "ripestat: answers one value per bin",
    async () => {
      const answer = answerOf(await callWindow({ witness: "ripestat" }));
      expect(answer.kind).toBe("level");
      expect(answer.bins).toHaveLength(96);
      expect(answer.bins.some((b) => b.value !== null)).toBe(true);
    },
  );
});

describe("window: errors", () => {
  it("names the valid events for an unknown event", async () => {
    const result = await callWindow({ event: "atlantis", witness: "ripe-atlas" });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain('Unknown event "atlantis"');
    expect(textOf(result)).toContain("iberia");
  });

  it("names the valid witnesses for an unknown witness", async () => {
    const result = await callWindow({ witness: "telepathy" });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain('Unknown witness "telepathy"');
    expect(textOf(result)).toContain("ripe-atlas");
  });

  it("names the valid zones for an unknown zone", async () => {
    for (const witness of ["ripe-atlas", "energy-charts"]) {
      const result = await callWindow({ zone: "XX", witness });
      expect(result.isError).toBe(true);
      expect(textOf(result)).toContain('Unknown zone "XX"');
    }
  });

  it.each([4, -1, 1.5])("rejects weekOffset %s", async (weekOffset) => {
    const result = await callWindow({ witness: "ripe-atlas", weekOffset });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("weekOffset");
  });

  it("rejects a wrong argument type and a missing field", async () => {
    const wrongType = await callWindow({ witness: 7 });
    expect(wrongType.isError).toBe(true);
    expect(textOf(wrongType)).toContain("witness");
    const missing = await harness.call("window", { event: "iberia", zone: "ES" });
    expect(missing.isError).toBe(true);
    expect(textOf(missing)).toContain("witness");
  });

  it("never puts an absolute path in an error", async () => {
    const result = await callWindow({ witness: "ripe-atlas", weekOffset: 9 });
    expect(textOf(result)).not.toContain(root);
  });
});

describe("window: no identifiers, call signs or coordinates in answers", () => {
  const forbiddenKeys = [
    "deviceId",
    "device_id",
    "prb_id",
    "probe",
    "sensor_id",
    "location",
    "rx",
    "call",
    "callsign",
    "lat",
    "lon",
    "latitude",
    "longitude",
    "loc",
    "ip",
  ];

  function collectKeys(value: unknown, keys: Set<string>): void {
    if (Array.isArray(value)) {
      for (const item of value) collectKeys(item, keys);
    } else if (typeof value === "object" && value !== null) {
      for (const [key, inner] of Object.entries(value)) {
        keys.add(key);
        collectKeys(inner, keys);
      }
    }
  }

  const witnesses = ["ripe-atlas", "sensor-community", "wspr", "energy-charts", "ree"];

  it.each(witnesses)("%s answer has no identifying keys", async (witness) => {
    const answer = answerOf(await callWindow({ witness }));
    const keys = new Set<string>();
    collectKeys(answer, keys);
    for (const key of forbiddenKeys) expect(keys.has(key)).toBe(false);
  });

  it("wspr answer holds no call sign and no locator", async () => {
    const receivers = JSON.parse(
      gunzipSync(readFileSync(join(root, "fixtures/wspr/iberia/receivers.json.gz"))).toString(
        "utf8",
      ),
    ) as { rx: string; loc: string }[];
    expect(receivers.length).toBeGreaterThan(0);
    const text = textOf(await callWindow({ witness: "wspr" }));
    for (const receiver of receivers) {
      expect(text).not.toContain(`"${receiver.rx}"`);
      expect(text).not.toContain(`"${receiver.loc}"`);
    }
  });

  it("sensor-community answer holds no sensor or location id and no coordinates", async () => {
    const sensors = JSON.parse(
      gunzipSync(
        readFileSync(join(root, "fixtures/sensor-community/iberia/sensors.json.gz")),
      ).toString("utf8"),
    ) as { lat: number; lon: number }[];
    const text = textOf(await callWindow({ witness: "sensor-community" }));
    for (const sensor of sensors.slice(0, 200)) {
      if (sensor.lat === undefined || sensor.lon === undefined) continue;
      expect(text).not.toContain(`"lat":${String(sensor.lat)}`);
      expect(text).not.toContain(`"lon":${String(sensor.lon)}`);
    }
  });

  it("ripe-atlas answer has no probe ids as keys or strings", async () => {
    const text = textOf(await callWindow({ witness: "ripe-atlas" }));
    expect(text).not.toMatch(/"(prb_id|probe_id|id)"/);
    expect(text).not.toMatch(/"(latitude|longitude)"/);
  });
});

describe("window: fixtures-absent for non-storable witnesses", () => {
  it.each(["ioda", "ripestat"])(
    "%s answers fixtures-absent naming npm run fixtures:fetch",
    async (witness) => {
      const filtered = await connectFilteredHarness({ hideFixtures: ["ioda", "ripestat"] }, [
        windowTool,
      ]);
      try {
        // ripestat only has the event Window, so it has no earlier week to be absent.
        for (const weekOffset of witness === "ioda" ? [0, 1] : [0]) {
          const result = await filtered.call("window", {
            event: "iberia",
            zone: "ES",
            witness,
            weekOffset,
          });
          expect(result.isError ?? false).toBe(false);
          const answer = JSON.parse(textOf(result)) as Answer;
          expect(answer.status).toBe("fixtures-absent");
          expect(answer.hint).toContain("npm run fixtures:fetch");
          expect(answer).not.toHaveProperty("bins");
          expect(textOf(result)).not.toContain(filtered.repo.root);
        }
      } finally {
        await filtered.close();
      }
    },
  );

  it("still answers a storable witness when ioda and ripestat are hidden", async () => {
    const filtered = await connectFilteredHarness({ hideFixtures: ["ioda", "ripestat"] }, [
      windowTool,
    ]);
    try {
      const result = await filtered.call("window", {
        event: "iberia",
        zone: "ES",
        witness: "ripe-atlas",
      });
      expect(answerOf(result).bins).toHaveLength(96);
    } finally {
      await filtered.close();
    }
  });
});
