/**
 * The neutral version of piece 1 for the ablation (`ablation.ts`): one global constant in place
 * of the Family's own baseline. The design forbids this in production; it is the point of the
 * ablation row. A device Family reads `p0 = 0.01` and the devices expected now; a level signal
 * reads median 0 and spread 1 in the unit of the signal.
 */
import type { BaselineOutcome } from "../baseline/baseline.js";

const DEVICE_P0 = 0.01;

export function neutralDeviceBaseline(devicesExpected: number): BaselineOutcome {
  return {
    status: "ok",
    baseline: {
      kind: "same_day",
      weeks: 0,
      median: devicesExpected,
      spread: 1,
      noSpread: false,
      widened: false,
      p0: DEVICE_P0,
      expected: devicesExpected,
    },
  };
}

export function neutralLevelBaseline(): BaselineOutcome {
  return {
    status: "ok",
    baseline: {
      kind: "same_day",
      weeks: 0,
      median: 0,
      spread: 1,
      noSpread: false,
      widened: false,
      p0: null,
      expected: null,
    },
  };
}
