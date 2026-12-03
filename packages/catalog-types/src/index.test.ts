import { describe, expect, it } from "vitest";
import * as entry from "./index";

describe("catalog-types entry", () => {
  it("exports only the pure readers and validators at runtime", () => {
    expect(Object.keys(entry).sort()).toEqual([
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
