import { describe, expect, it } from "vitest";
import type { QueuedReport, ReportKind } from "./program.ts";
import { DAMAGED_DIAGNOSTIC, ReportQueue } from "./queue.ts";
import type { QueueIO } from "./queue.ts";

const entry = (kind: ReportKind, t: number): QueuedReport => ({
  kind,
  report: { charging: kind === "beat", t, id: "00000000-0000-4000-8000-000000000000", zone: "ES" },
});
const tag = (q: ReportQueue): string[] => q.entries().map((e) => `${e.kind}@${String(e.report.t)}`);

function memory(initial: string | null = null): QueueIO & { text: string | null; writes: number } {
  const io = {
    text: initial,
    writes: 0,
    read: () => io.text,
    replace: (t: string) => {
      io.text = t;
      io.writes += 1;
    },
  };
  return io;
}

describe("Report_Queue, hand-computed example of the design (bound 3)", () => {
  it("drops the oldest beat first, as in the design", () => {
    const io = memory();
    const q = ReportQueue.load(io, 3, () => undefined);
    for (const e of [entry("beat", 100), entry("change", 200), entry("beat", 300)]) q.push(e);
    expect(tag(q)).toEqual(["beat@100", "change@200", "beat@300"]);
    q.push(entry("beat", 400));
    expect(tag(q)).toEqual(["change@200", "beat@300", "beat@400"]);
    q.push(entry("beat", 500));
    expect(tag(q)).toEqual(["change@200", "beat@400", "beat@500"]);
    q.push(entry("change", 600));
    expect(tag(q)).toEqual(["change@200", "beat@500", "change@600"]);
  });

  it("drops the oldest change only when no beat is queued", () => {
    const q = ReportQueue.load(memory(), 3, () => undefined);
    for (const t of [100, 200, 300]) q.push(entry("change", t));
    q.push(entry("change", 400));
    expect(tag(q)).toEqual(["change@200", "change@300", "change@400"]);
  });
});

describe("Report_Queue bounds, order and disk", () => {
  it("never holds more than the bound and keeps arrival order and original times", () => {
    const q = ReportQueue.load(memory(), 5, () => undefined);
    for (let t = 1; t <= 40; t += 1) q.push(entry(t % 7 === 0 ? "change" : "beat", t * 10));
    const times = q.entries().map((e) => e.report.t);
    expect(times.length).toBeLessThanOrEqual(5);
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(times).toContain(350);
  });

  it("shifts oldest first and rewrites the file each time", () => {
    const io = memory();
    const q = ReportQueue.load(io, 3, () => undefined);
    q.push(entry("beat", 1));
    q.push(entry("change", 2));
    expect(q.shift()?.report.t).toBe(1);
    expect(io.text).toBe(`${JSON.stringify(entry("change", 2))}\n`);
    q.shift();
    expect(io.text).toBe("");
  });

  it("keeps the queue over a restart", () => {
    const io = memory();
    const first = ReportQueue.load(io, 3, () => undefined);
    first.push(entry("beat", 10));
    first.push(entry("change", 20));
    const second = ReportQueue.load(io, 3, () => undefined);
    expect(tag(second)).toEqual(["beat@10", "change@20"]);
  });

  it("starts empty with one diagnostic on a damaged file and leaves it until the next write", () => {
    const io = memory(
      '{"kind":"beat","report":{"charging":true,"t":1,"id":"x","zone":"ES","ip":"1"}}\n',
    );
    const seen: string[] = [];
    const q = ReportQueue.load(io, 3, (l) => seen.push(l));
    expect(q.size).toBe(0);
    expect(seen).toEqual([DAMAGED_DIAGNOSTIC]);
    expect(io.writes).toBe(0);
    q.push(entry("beat", 5));
    expect(io.writes).toBe(1);
  });

  it("treats a file that throws on read as damaged, and a missing file as empty without a diagnostic", () => {
    const seen: string[] = [];
    const broken = {
      read: () => {
        throw new Error("EIO");
      },
      replace: () => undefined,
    };
    expect(ReportQueue.load(broken, 3, (l) => seen.push(l)).size).toBe(0);
    expect(seen).toHaveLength(1);
    ReportQueue.load(memory(null), 3, (l) => seen.push(l));
    expect(seen).toHaveLength(1);
  });
});
