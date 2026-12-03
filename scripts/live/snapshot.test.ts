import { describe, expect, it } from "vitest";
import { validateStateFile } from "@flatline/catalog-types";
import { runSnapshot } from "./snapshot.ts";
import { snapshotArgs } from "./run-testkit.ts";

const ZONES = ["DE", "ES", "PT"];

describe("snapshot from recorded-looking payloads", () => {
  it("writes the reading", async () => {
    const t = Date.now();
    const r = await runSnapshot(
      snapshotArgs({ zones: ZONES, dark: { ES: { share: 0.8, fromBin: 80 } } }),
    );
    if (!r.ok) throw new Error(r.error);
    console.log(r.value.log.join("\n"), Date.now() - t, "ms");
    for (const [p, t] of r.value.files) console.log(p, t.length);
    const s = JSON.parse(r.value.files.get("api/v1/state.json") as string);
    expect(validateStateFile(s).ok).toBe(true);
    console.log(JSON.stringify(s.zones.ES, null, 1).slice(0, 1800));
    console.log(JSON.stringify(s.devices).slice(0, 600), JSON.stringify(s.sources).slice(0, 1500));
  });
});
