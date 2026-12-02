import { describe, expect, it } from "vitest";
import { answerQuery } from "./query.js";
import { openLine } from "./query-replies.js";
import { QUERY_WORDS } from "./tokens.js";
import { enc, utf8 } from "./test-support/encode-helpers.js";
import { makeLookup } from "./test-support/lookup-double.js";
import { makeResult } from "./test-support/zone-result-fixture.js";

/** A fixed excerpt of the credit column of docs/SOURCES.md. */
const ELEXON = "Contains BMRS data © Elexon Limited copyright and database right <year>";
const ELEXON_SENT = "Contains BMRS data (c) Elexon Limited copyright and database right <year>";
const second = "Second credit line";

const lookup = makeLookup({
  ES: { result: makeResult(), credits: [ELEXON, second] },
  FR: { result: makeResult({ zone: "FR" }), origin: "recorded" },
  PT: {
    result: makeResult({
      zone: "PT",
      episode: { open: false, openedAt: null, recovering: false },
    }),
  },
});

describe("answerQuery fixed replies", () => {
  it("answers a zone code with its long line", () => {
    expect(answerQuery("ES", lookup)).toEqual([enc(makeResult(), "long")]);
  });

  it("answers ZONE SHORT with the short line", () => {
    expect(answerQuery("ES SHORT", lookup)).toEqual([enc(makeResult(), "short")]);
  });

  it("ignores case, outer spaces and repeated spaces", () => {
    const want = [enc(makeResult(), "short")];
    expect(answerQuery("  es   short ", lookup)).toEqual(want);
    expect(answerQuery("Es Short", lookup)).toEqual(want);
  });

  it("passes a recorded origin to the encoder, so the line has the replay mark", () => {
    const [line] = answerQuery("FR", lookup);
    expect(line?.startsWith("FL1.REC FR ")).toBe(true);
  });

  it("HELP lists every query word within the long bound", () => {
    const [line, ...more] = answerQuery("help", lookup);
    expect(more).toEqual([]);
    for (const w of QUERY_WORDS) expect(line).toContain(w.token);
    expect(utf8(line ?? "")).toBeLessThanOrEqual(200);
  });

  it("CREDITS gives one line per credit line, as written but in ASCII", () => {
    expect(answerQuery("ES CREDITS", lookup)).toEqual([ELEXON_SENT, second]);
  });

  it("CREDITS cuts a credit line longer than the long bound", () => {
    const long = makeLookup({ ES: { result: makeResult(), credits: ["x".repeat(500)] } });
    expect(answerQuery("ES CREDITS", long)).toEqual(["x".repeat(200)]);
  });

  it("says the zone has no answer and states no level", () => {
    const [line] = answerQuery("DE", lookup);
    expect(line).toBe("No answer for DE.");
    expect(line).not.toMatch(/NONE|WATCH|CONFIRMED/);
    expect(answerQuery("DE SHORT", lookup)).toEqual(["No answer for DE."]);
    expect(answerQuery("DE CREDITS", lookup)).toEqual(["No answer for DE."]);
  });

  it("says how to ask when the text is not understood", () => {
    const bad = [
      "",
      "   ",
      "ES LONG",
      "ES SHORT X",
      "e\u0007s",
      "ES\nSHORT",
      "É",
      "X".repeat(10001),
    ];
    for (const text of bad) {
      const out = answerQuery(text, lookup);
      expect(out).toHaveLength(1);
      expect(out[0]).toContain("Not understood");
      expect(utf8(out[0] ?? "")).toBeLessThanOrEqual(200);
    }
  });

  it("answers a result that cannot be encoded without a figure", () => {
    const broken = makeLookup({ ES: { result: makeResult({ hindsight: true }) } });
    expect(answerQuery("ES", broken)).toEqual(["No usable answer for ES."]);
  });

  it("does not throw when the lookup throws", () => {
    const bad = {
      ...lookup,
      resultFor: (): never => {
        throw new Error("x");
      },
    };
    expect(answerQuery("ES", bad)[0]).toContain("Not understood");
  });
});

describe("OPEN", () => {
  it("lists the zones with an open episode", () => {
    expect(answerQuery("open", lookup)).toEqual(["Open: ES FR"]);
  });

  it("says none when no episode is open", () => {
    expect(answerQuery("OPEN", makeLookup({}))).toEqual(["Open: none"]);
  });

  it("lists as many zones as fit, then the count left out", () => {
    const zones = Array.from(
      { length: 80 },
      (_, i) => `A${String.fromCharCode(65 + (i % 26))}-${i}`,
    );
    const line = openLine(zones);
    expect(utf8(line)).toBeLessThanOrEqual(200);
    const shown = line.split(" ").slice(1, -1);
    expect(shown).toEqual(zones.slice(0, shown.length));
    expect(line.endsWith(` +${zones.length - shown.length}`)).toBe(true);
    const next = `${line.slice(0, line.lastIndexOf(" +"))} ${zones[shown.length]} +${zones.length - shown.length - 1}`;
    expect(utf8(next)).toBeGreaterThan(200);
  });
});
