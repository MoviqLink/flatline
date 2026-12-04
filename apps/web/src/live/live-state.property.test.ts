import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { StateLevel } from "@flatline/catalog-types";
import { stateWith, T } from "../test-support/live-state.js";
import { liveView } from "./live-state.js";
import { ageText, nameList, sentenceFor } from "./live-words.js";

const levels = fc.array(fc.constantFrom<StateLevel>("none", "watch", "confirmed", "no_reading"), {
  maxLength: 12,
});
const fresh = (s: ReturnType<typeof stateWith>) => ({
  ok: true as const,
  value: s,
  ageSeconds: 60,
});
const stale = (s: ReturnType<typeof stateWith>) => ({
  ok: false as const,
  status: "stale" as const,
  reason: "old",
  value: s,
  ageSeconds: 9000,
});

describe("liveView", () => {
  // Property 1: Stale view
  it("never shows a level as current when the reading is stale", () => {
    fc.assert(
      fc.property(levels, (ls) => {
        const v = liveView(stale(stateWith(ls)), T + 9000);
        expect(v.pill.kind).toBe("stale");
        expect(v.pill.text).toBe("Update pending");
        expect(v.heroSentence).toBe("The live reading is stale.");
        expect(v.zones.every((z) => z.greyed)).toBe(true);
      }),
    );
  });

  it("treats a fresh result older than the reading's own limit as stale", () => {
    expect(liveView(fresh(stateWith(["confirmed"])), T + 2701).freshness).toBe("stale");
  });

  // Property 3: Absent reading
  it("gives no counters and the absent sentence without a reading", () => {
    const v = liveView({ ok: false, status: "absent", reason: "404" }, T);
    expect(v.counters).toBeNull();
    expect(v.heroSentence).toBe("No live reading yet.");
    expect(v.pill.text).toBe("NOT LIVE");
    expect(liveView({ ok: false, status: "unreachable", reason: "x" }, T).failed).toBe(true);
  });

  it("gives the pill and the sentence of each fresh state", () => {
    const at = (ls: StateLevel[], kind: "electrical" | null = "electrical") =>
      liveView(fresh(stateWith(ls, kind)), T + 240);
    expect(at(["none", "none"]).pill.text).toBe("Grid stable");
    expect(at(["none", "no_reading"]).pill.kind).toBe("partial");
    expect(at(["no_reading"]).pill.kind).toBe("not_live");
    expect(at(["none"]).heroSentence).toBe("No blackout detected.");
    expect(at(["none"]).heroLabel).toBe("LIVE READING · UPDATED 4 MIN AGO");
    expect(at(["confirmed", "none"]).pill.text).toBe("1 CONFIRMED");
    expect(at(["confirmed"]).heroSentence).toBe("Power outage confirmed in Spain.");
    expect(at(["confirmed"], null).heroSentence).toBe(
      "Disruption confirmed in Spain, cause undetermined.",
    );
    expect(at(["watch", "none"]).pill.text).toBe("1 ON WATCH");
    expect(at(["watch"]).heroSentence).toBe("Something is wrong in Spain. Not confirmed yet.");
    expect(at(["watch", "watch"]).heroSentence).toBe(
      "Something is wrong in Spain and Portugal. Not confirmed yet.",
    );
    expect(at(["confirmed", "confirmed", "confirmed", "confirmed"]).heroSentence).toBe(
      "Power outage confirmed in Spain, Portugal and 2 more.",
    );
    expect(at(["confirmed", "confirmed", "confirmed", "confirmed"]).pill.text).toBe("4 CONFIRMED");
  });

  // Property 4: No reading is not normal
  it("counts a zone with no reading under no reading, never under normal", () => {
    fc.assert(
      fc.property(levels, (ls) => {
        const v = liveView(fresh(stateWith(ls)), T + 60);
        expect(v.counters?.noReading).toBe(ls.filter((l) => l === "no_reading").length);
        if (ls.length > 0 && ls.every((l) => l === "no_reading"))
          expect(v.pill.kind).not.toBe("quiet");
      }),
    );
  });
});

describe("words", () => {
  // Property 2: Sentence length
  it("names at most two zones and adds 'and N more' exactly when there are more", () => {
    fc.assert(
      fc.property(
        fc.array(fc.stringMatching(/^[A-Z][a-z]{1,8}$/), { minLength: 1, maxLength: 9 }),
        (names) => {
          const s = nameList(names);
          expect(s.includes("more")).toBe(names.length > 2);
          if (names.length > 2)
            expect(s).toBe(`${names[0]}, ${names[1]} and ${names.length - 2} more`);
          const refs = names.map((name) => ({ name, kind: "electrical" as const }));
          expect(sentenceFor(refs, [])).toBe(`Power outage confirmed in ${s}.`);
        },
      ),
    );
  });
  it("writes the age in plain words", () => {
    expect([ageText(10), ageText(240), ageText(7300), ageText(90000)]).toEqual([
      "just now",
      "4 min ago",
      "2 h ago",
      "1 day ago",
    ]);
  });
});
