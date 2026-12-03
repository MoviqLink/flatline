import { describe, expect, it } from "vitest";
import type { ScoreboardFile } from "@flatline/catalog-types";
import { delayWords, falseAlarmSentence } from "./events-words.js";

const file = (blackouts: number): ScoreboardFile =>
  ({
    headline: {
      falseAlarmsWatch: { alarms: { value: 6 } },
      falseAlarmsConfirmed: { alarms: { value: 2 } },
      controlZoneHours: { value: 100 },
      falseBlackoutAlarms: { value: blackouts },
    },
  }) as unknown as ScoreboardFile;

describe("accuracy words", () => {
  it("writes delays in seconds below 600 and in minutes from 600, with no sign", () => {
    expect(delayWords(120)).toBe("120 s after the onset");
    expect(delayWords(-599)).toBe("599 s before the onset");
    expect(delayWords(-14760)).toBe("246 min before the onset");
    expect(delayWords(600)).toBe("10 min after the onset");
  });
  it("gives the false blackout figure when it is not 0", () => {
    expect(falseAlarmSentence(file(0))).toBe(
      "On ordinary days it raised 6 watches and 2 confirmed alarms in 100 zone-hours. None of them was called a power blackout.",
    );
    expect(falseAlarmSentence(file(3))).toContain("3 of them were called a power blackout.");
  });
});
