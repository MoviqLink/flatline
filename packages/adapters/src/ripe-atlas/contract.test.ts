/**
 * Contract test: the ripe-atlas adapter against every recorded event under
 * `fixtures/ripe-atlas/`. Fixtures and `reference/` are read from disk only.
 * Nothing is written and no network is used.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";

import type { AdapterSuccess, DeviceWitness } from "../types.js";
import { parseConnections, parseProbeArchive } from "./adapter.js";

const ROOT = fileURLToPath(new URL("../../../../", import.meta.url));
const FIXTURES = join(ROOT, "fixtures", "ripe-atlas");
const ALPHA2 = /^[A-Z]{2}$/;

function readGzJson(path: string): unknown {
  return JSON.parse(gunzipSync(readFileSync(path)).toString("utf8"));
}

interface RefEvent {
  id: string;
  countries: string[];
}
interface RefZone {
  country: string;
  probesConnected: number;
}
interface ExpectedEvent {
  id: string;
  zones: RefZone[];
}

const events = JSON.parse(
  readFileSync(join(ROOT, "reference", "events.json"), "utf8"),
) as RefEvent[];
const expected = (
  JSON.parse(readFileSync(join(ROOT, "reference", "expected.json"), "utf8")) as {
    events: ExpectedEvent[];
  }
).events;

// Enumerated dynamically: every sub-folder of fixtures/ripe-atlas.
const eventFolders = readdirSync(FIXTURES, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();

function okOrThrow<W extends DeviceWitness>(
  result:
    | { ok: true; witness: W; skipReport: AdapterSuccess<W>["skipReport"] }
    | { ok: false; error: { code: string } },
): AdapterSuccess<W> {
  if (!result.ok) throw new Error(`adapter failed: ${result.error.code}`);
  return result as AdapterSuccess<W>;
}

describe("ripe-atlas contract (recorded fixtures)", () => {
  it("finds at least one event folder, and one per event in reference/events.json", () => {
    expect(eventFolders.length).toBeGreaterThan(0);
    expect(eventFolders).toEqual(events.map((e) => e.id).sort());
  });

  describe.each(eventFolders)("%s", (folder) => {
    const probesRaw = readGzJson(join(FIXTURES, folder, "probes.json.gz"));
    const connectionsRaw = readGzJson(join(FIXTURES, folder, "connections.json.gz"));
    const connectionCount = (connectionsRaw as unknown[]).length;

    const archive = okOrThrow(parseProbeArchive(probesRaw));
    const log = okOrThrow(parseConnections(connectionsRaw, archive.witness));

    it("parses the probe archive and the connection log successfully", () => {
      expect(archive.witness.kind).toBe("device");
      expect(log.witness.kind).toBe("device");
    });

    it("reports skip counts that add up", () => {
      for (const report of [archive.skipReport, log.skipReport]) {
        expect(report.read).toBe(report.kept + report.skipped);
        expect(Object.values(report.byReason).reduce((a, b) => a + b, 0)).toBe(report.skipped);
      }
      expect((probesRaw as { objects: unknown[] }).objects.length).toBe(archive.skipReport.read);
      expect(connectionCount).toBe(log.skipReport.read);
    });

    it("emits events + skipped equal to the connection records read", () => {
      expect(log.witness.events.length + log.skipReport.skipped).toBe(connectionCount);
    });

    it("uses upper-case alpha-2 zones and finite times and counts", () => {
      for (const population of archive.witness.populations) {
        expect(population.zone).toMatch(ALPHA2);
        expect(Number.isFinite(population.count)).toBe(true);
        for (const device of population.devices) {
          expect(device.zone).toBe(population.zone);
          expect(device.lat === null || Number.isFinite(device.lat)).toBe(true);
          expect(device.lon === null || Number.isFinite(device.lon)).toBe(true);
        }
      }
      const populationZones = new Set(archive.witness.populations.map((p) => p.zone));
      for (const event of log.witness.events) {
        expect(event.zone).toMatch(ALPHA2);
        expect(populationZones.has(event.zone)).toBe(true);
        expect(Number.isFinite(event.t)).toBe(true);
      }
    });

    it("gives every event country the Connected population the reference states", () => {
      const listed = events.find((e) => e.id === folder)?.countries ?? [];
      const refZones = expected.find((e) => e.id === folder)?.zones ?? [];
      expect(listed.length).toBeGreaterThan(0);
      for (const country of listed) {
        const reference = refZones.find((z) => z.country === country);
        expect(reference, `${country} missing in reference/expected.json`).toBeDefined();
        const population = archive.witness.populations.find((p) => p.zone === country);
        const count = population?.count ?? 0;
        // Exact match with the reference count, so a zone the reference itself
        // reports as empty (no probes in the archive) is empty here too.
        expect(count, `${folder}/${country}`).toBe(reference?.probesConnected);
        if ((reference?.probesConnected ?? 0) > 0) expect(count).toBeGreaterThan(0);
      }
    });
  });
});
