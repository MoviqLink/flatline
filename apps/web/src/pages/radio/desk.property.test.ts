// @vitest-environment node
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { answerQuery } from "@flatline/compact";
import { iberiaTestBundle } from "../../test-support/iberia-test-bundle.js";
import { deskReply } from "./desk.js";
import { lookupFromBundle } from "./desk-lookup.js";

const lookup = lookupFromBundle({ ...iberiaTestBundle, kind: "recorded" }, "peak");
const zone = fc.constantFrom(...iberiaTestBundle.zones, "XX", "DE");
const valid = fc.oneof(
  fc.constantFrom("HELP", "OPEN", "help", " open "),
  fc.tuple(zone, fc.constantFrom("", " SHORT", " CREDITS", " short")).map(([z, w]) => `${z}${w}`),
);
const enc = new TextEncoder();

describe("radio desk", () => {
  // Property 7: Radio desk bytes
  it("gives the same bytes as the gateway's parser for any valid query", () => {
    fc.assert(
      fc.property(valid, (q) => {
        const r = deskReply(q, lookup);
        expect(r.lines).toEqual(answerQuery(q, lookup));
        expect(r.bytes).toEqual(r.lines.map((l) => enc.encode(l).length));
      }),
    );
  });
  // Property 8: Radio desk error
  it("answers an invalid or over-long query with the gateway's own error line", () => {
    const error = answerQuery("", lookup);
    fc.assert(
      fc.property(
        fc.oneof(
          fc.stringMatching(/^[a-z]{3,10} [a-z]{3,10} [a-z]{3}$/),
          fc.constant("x".repeat(600)),
        ),
        (q) => {
          expect(deskReply(q, lookup).lines).toEqual(error);
        },
      ),
    );
  });
  it("marks a replay line with .REC and decodes it field by field", () => {
    const r = deskReply("ES", lookup);
    expect(r.lines[0]?.startsWith("FL1.REC")).toBe(true);
    expect(r.decoded?.[0]?.words).toContain("recorded replay");
    expect(r.decoded?.some((f) => f.words.startsWith("Level:"))).toBe(true);
    expect(deskReply("ES SHORT", lookup).limit).toBe(67);
  });
});
