import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parseSignals } from "./adapter.js";

const ROOT = resolve(import.meta.dirname, "../../../..");
const IODA_DIR = join(ROOT, "fixtures", "ioda");
const FILE_NAME = /^([A-Z]{2})(?:\.minus[123]w)?\.json$/;

const IS_EVENT_FILE = /^[A-Z]{2}\.json$/;

/** Every `<CC>.json` and `<CC>.minus{1,2,3}w.json` under fixtures/ioda, event subfolders included. */
function listPayloads(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const found: string[] = [];
  for (const name of readdirSync(dir).sort()) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) found.push(...listPayloads(path));
    else if (FILE_NAME.test(name)) found.push(path);
  }
  return found;
}

const files = listPayloads(IODA_DIR);

if (files.length === 0) {
  describe.skip("ioda contract (no payload files in fixtures/ioda: run `npm run fixtures:fetch`)", () => {
    it("runs the adapter on every fixture file", () => {});
  });
} else {
  describe(`ioda contract (${files.length} files)`, () => {
    it.each(files.map((f) => [relative(IODA_DIR, f), f] as const))("%s", (_label, path) => {
      const name = path.slice(path.lastIndexOf("/") + 1);
      const zone = FILE_NAME.exec(name)?.[1] ?? "";
      const payload: unknown = JSON.parse(readFileSync(path, "utf8"));

      const result = parseSignals(payload, zone);
      expect(result.ok).toBe(true);
      if (!result.ok) return;

      const { read, kept, skipped } = result.skipReport;
      expect(read).toBe(kept + skipped);

      const series = result.witness.series;
      for (const s of series) {
        expect(s.zone).toMatch(/^[A-Z]{2}$/);
        if (s.kind === "regular") {
          expect(Number.isFinite(s.from)).toBe(true);
          expect(Number.isFinite(s.step)).toBe(true);
          for (const v of s.values) if (v !== null) expect(Number.isFinite(v)).toBe(true);
        } else {
          for (const p of s.points) {
            expect(Number.isFinite(p.t)).toBe(true);
            expect(Number.isFinite(p.value)).toBe(true);
          }
        }
      }

      // Event files must carry both signals. Control files (`.minus{1,2,3}w`) may lack one:
      // the source returned no ping-slash24 for PK minus3w and LK minus2w.
      if (IS_EVENT_FILE.test(name)) {
        expect(series.some((s) => s.signal === "ping-slash24")).toBe(true);
        expect(series.some((s) => s.signal === "bgp")).toBe(true);
      }
    });
  });
}
