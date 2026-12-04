import { describe, expect, it } from "vitest";
import * as entry from "./index";

describe("catalog-types entry", () => {
  it("exports only the public constants, readers and validators at runtime", () => {
    expect(Object.keys(entry).sort()).toEqual([
      "DISTRIBUTOR_REPORT_MAX_AGE_SECONDS",
      "LIVE_NAME_PREFIX",
      "SIMULATION_PREFIX",
      "STATE_STALE_SECONDS",
      "checkProvenance",
      "readScoreboardFile",
      "validateCatalogIndex",
      "validateReplayBundle",
      "validateStateFile",
    ]);
  });
});
