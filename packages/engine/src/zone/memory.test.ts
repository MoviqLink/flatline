import { describe, expect, it } from "vitest";

import { hourOfWeekBaseline } from "../baseline/baseline.js";
import { slotOf } from "../baseline/slot.js";
import { settings } from "../zone-update.testkit.js";
import { EMPTY_MEMORY, pushBin } from "./memory.js";

const BIN = 1_745_834_400;

describe("pushBin", () => {
  it("keeps the raw device count of a one-bin slot, so p0 stays below 1 when the drift is the fleet size", () => {
    // Radio: slots of 300 s. Two earlier weeks, each a finished slot of 60 devices with 2 silent.
    let memory = EMPTY_MEMORY;
    const week = 604_800;
    for (const bin of [BIN - 2 * week, BIN - week, BIN - week + 300]) {
      memory = pushBin(memory, "radio", bin, { value: 60, silent: 2 }, 300, 60, false, settings);
    }
    const ring = memory.slots[String(slotOf(BIN - 2 * week, 300))];
    expect(ring?.weeks[0]).toEqual({ c: 1, h: null, silent: 2, devicesSum: 60 });
    const b = hourOfWeekBaseline(ring?.weeks ?? [], settings, 60);
    expect(ring?.weeks).toHaveLength(2);
    expect(b?.p0).toBeCloseTo(4.5 / 121, 12);
  });

  it("does not push while an Episode is open", () => {
    const memory = pushBin(
      EMPTY_MEMORY,
      "radio",
      BIN,
      { value: 60, silent: 2 },
      300,
      60,
      true,
      settings,
    );
    expect(memory).toBe(EMPTY_MEMORY);
  });
});
