import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  SETTINGS_PATH,
  cadenceFloor,
  measureCadenceFloors,
  withMeasurements,
  type Report,
} from "./measure-cadence.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

interface Entry {
  value: number;
  kind: string;
  measuredFrom: string[];
  measuredBy: string;
}

function committedFloors(): [string, Entry][] {
  const file = JSON.parse(readFileSync(join(root, SETTINGS_PATH), "utf8")) as {
    settings: Record<string, Entry>;
  };
  return Object.entries(file.settings).filter(([name]) => name.startsWith("cadenceFloor."));
}

describe("cadenceFloor (hand example)", () => {
  const series = (device: string, start: number, gap: number, count: number): Report[] =>
    Array.from({ length: count }, (_, i) => ({ device, t: start + i * gap }));

  it("is the median over devices of each device's median gap, before the onset", () => {
    const reports = [
      ...series("a", 0, 100, 6), // five gaps of 100
      ...series("b", 0, 200, 6), // five gaps of 200
      ...series("c", 0, 50, 3), // two gaps: no known rhythm, left out
      { device: "a", t: 5000 }, // at or after the onset: ignored
    ];
    expect(cadenceFloor(reports, 5000, 4)).toEqual({ value: 150, devices: 2 });
  });

  it("counts a repeated second once and finds nothing without a known rhythm", () => {
    const repeated = [...series("a", 0, 100, 6), ...series("a", 0, 100, 6)];
    expect(cadenceFloor(repeated, 10_000, 4)).toEqual({ value: 100, devices: 1 });
    expect(cadenceFloor(series("a", 0, 100, 3), 10_000, 4)).toBeNull();
  });
});

describe("committed Cadence_Floor values (Requirement 37)", () => {
  it("names a heartbeat source each, as measured, with the script", () => {
    const floors = committedFloors();
    expect(floors.map(([name]) => name).sort()).toEqual([
      "cadenceFloor.sensor-community",
      "cadenceFloor.wspr",
    ]);
    for (const [, entry] of floors) {
      expect(entry.kind).toBe("measured");
      expect(entry.measuredBy).toBe("scripts/measure-cadence.ts");
    }
  });

  it("finds every file named in the settings, and names one that is absent", () => {
    for (const [name, entry] of committedFloors()) {
      for (const file of entry.measuredFrom) {
        expect(existsSync(join(root, file)), `${name}: missing file ${file}`).toBe(true);
      }
    }
  });

  it("measures again from the same files and gets the committed value", () => {
    const again = new Map(measureCadenceFloors(root).map((m) => [`cadenceFloor.${m.source}`, m]));
    for (const [name, entry] of committedFloors()) {
      const measured = again.get(name);
      expect(measured, name).toBeDefined();
      expect(measured?.value, name).toBe(entry.value);
      expect(measured?.measuredFrom, name).toEqual(entry.measuredFrom);
    }
  });

  it("is what the script would write: the committed file needs no change", async () => {
    const text = readFileSync(join(root, SETTINGS_PATH), "utf8");
    expect(await withMeasurements(root, measureCadenceFloors(root))).toBe(text);
  });

  it("fails and names the file when a fixture is absent", () => {
    expect(() => measureCadenceFloors(join(root, ".cache", "no-such-root"))).toThrow(/reference/);
  });
});
