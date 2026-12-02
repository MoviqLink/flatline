import type { ZoneResult } from "@flatline/engine";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { decodeLine } from "./decode-line.js";
import { encodeLine } from "./encode-line.js";
import type { LineFields, Size } from "./fields.js";
import { roundUnit } from "./format.js";
import type { Origin } from "./lookup.js";
import { origins, sizes, validResults } from "./test-support/arbitraries.js";

const minute = (s: number): number => Math.floor(s / 60) * 60;

/** Fields a line of either size always carries. */
function expectRequired(f: LineFields, r: ZoneResult, origin: Origin): void {
  expect(f.formatVersion).toBe(1);
  expect(f.origin).toBe(origin);
  expect(f.provisional).toBe(r.provisional);
  expect(f.zone).toBe(r.zone);
  expect(f.bin).toBe(minute(r.bin));
  expect(f.level).toBe(r.level);
  expect(f.kind).toBe(r.level === "confirmed" ? r.kind : null);
  expect(f.pOutage).toBe(roundUnit(r.pOutage.value));
  expect(f.noWitness).toBe(r.note !== null);
}

/** The long line drops nothing under the default limit, so every field is carried. */
function expectLong(f: LineFields, r: ZoneResult): void {
  const lower = r.fusedDarkShareInterval.lower;
  const none = r.note !== null;
  expect(f.darkShare).toBe(none ? null : roundUnit(r.fusedDarkShare.value));
  expect(f.intervalUpper).toBe(none ? null : roundUnit(r.fusedDarkShareInterval.upper.value));
  expect(f.intervalLower).toBe(none || lower === null ? null : roundUnit(lower.value));
  expect(f.supportingBlocks).toBe(r.supportingBlocks.length);
  expect(f.since).toBe(
    r.episode.open && r.episode.openedAt !== null ? minute(r.episode.openedAt) : null,
  );
  expect(f.recovering).toBe(r.episode.open && r.episode.recovering);
}

/** The short line carries no block count or `since`, and a dropped field reads as absent. */
function expectShort(f: LineFields, r: ZoneResult): void {
  const lower = r.fusedDarkShareInterval.lower;
  const wantRecovering = r.episode.open && r.episode.recovering;
  expect(f.supportingBlocks).toBeNull();
  expect(f.since).toBeNull();
  if (f.recovering) expect(wantRecovering).toBe(true);
  if (f.darkShare !== null) expect(f.darkShare).toBe(roundUnit(r.fusedDarkShare.value));
  if (f.intervalUpper !== null) {
    expect(f.darkShare).not.toBeNull();
    expect(f.intervalUpper).toBe(roundUnit(r.fusedDarkShareInterval.upper.value));
    expect(f.intervalLower).toBe(lower === null ? null : roundUnit(lower.value));
  }
  if (r.note === null) {
    // Drop order: interval, then EASING, then dark share (Requirement 3.5).
    if (f.darkShare === null) expect(f.recovering).toBe(false);
    if (wantRecovering && !f.recovering) expect(f.intervalUpper).toBeNull();
    if (f.darkShare === null) expect(f.intervalUpper).toBeNull();
  } else {
    expect(f.darkShare).toBeNull();
    expect(f.intervalUpper).toBeNull();
  }
}

describe("round trip of every carried field", () => {
  // Feature: field-kit, Property 1: Round trip of every carried field, both sizes, all origins
  it("decodes an encoded line to the fields the line carries", () => {
    fc.assert(
      fc.property(validResults, sizes, origins, (r, size: Size, origin) => {
        const encoded = encodeLine(r, size, { origin });
        expect(encoded.ok).toBe(true);
        if (!encoded.ok) return;
        const decoded = decodeLine(encoded.line);
        expect(decoded.ok).toBe(true);
        if (!decoded.ok) return;
        expectRequired(decoded.fields, r, origin);
        if (size === "long") expectLong(decoded.fields, r);
        else expectShort(decoded.fields, r);
      }),
      { numRuns: 1000 },
    );
  });
});
