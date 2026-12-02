import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parseCountryRoutingStats } from "./adapter.js";

// Contract test against the real RIPEstat payloads in fixtures/ripestat/.
// The payloads are not committed (see fixtures/ripestat/README.md). Read only.

const root = fileURLToPath(new URL("../../../../fixtures/ripestat/", import.meta.url));
const FILE = /^([A-Z]{2})\.json$/;

interface Fixture {
  readonly path: string;
  readonly label: string;
  readonly zone: string;
}

function findFixtures(dir: string): Fixture[] {
  if (!existsSync(dir)) return [];
  const found: Fixture[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      found.push(...findFixtures(full));
    } else {
      const m = FILE.exec(entry.name);
      if (m)
        found.push({ path: full, label: `${basename(dir)}/${entry.name}`, zone: m[1] as string });
    }
  }
  return found.sort((a, b) => a.label.localeCompare(b.label));
}

const fixtures = findFixtures(root);

if (fixtures.length === 0) {
  describe.skip("ripestat contract (no fixtures: run `npm run fixtures:fetch`)", () => {
    it("needs fixtures/ripestat payloads", () => {});
  });
} else {
  describe("ripestat contract", () => {
    for (const fx of fixtures) {
      it(`parses ${fx.label}`, () => {
        const raw: unknown = JSON.parse(readFileSync(fx.path, "utf8"));
        const result = parseCountryRoutingStats(raw, fx.zone);
        if (!result.ok)
          throw new Error(`${fx.label}: ${result.error.code}: ${result.error.message}`);

        const { series } = result.witness;
        expect(series.length).toBe(3);
        for (const s of series) {
          expect(s.zone).toMatch(/^[A-Z]{2}$/);
          expect(s.zone).toBe(fx.zone);
          expect(s.kind).toBe("irregular");
          if (s.kind !== "irregular") continue;
          for (const p of s.points) {
            expect(Number.isFinite(p.t)).toBe(true);
            expect(Number.isFinite(p.value)).toBe(true);
          }
        }

        const r = result.skipReport;
        expect(r.read).toBe(r.kept + r.skipped);
        expect(r.kept).toBe(
          series.reduce((n, s) => n + (s.kind === "irregular" ? s.points.length : 0), 0),
        );
      });
    }

    it("ran every fixture file found", () => {
      expect(fixtures.length).toBeGreaterThan(0);
      console.info(`ripestat contract: ${fixtures.length} fixture files`);
    });
  });
}
