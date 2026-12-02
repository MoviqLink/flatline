/**
 * Report_Queue: undelivered reports, kept on disk as NDJSON, oldest first.
 *
 * One `{kind, report}` object per line. The bound is `queueMaxReports`. When it is exceeded the
 * oldest beat goes first, and the oldest change only when no beat is queued (the new entry counts
 * as queued). Every entry keeps its original `t`. The file is rewritten whole through
 * `QueueIO.replace`, which the real IO does with a temporary file and a rename.
 * A damaged or unreadable file starts an empty queue and is left untouched until the next write.
 */
import type { SentinelReport } from "@flatline/compact";
import type { QueuedReport } from "./program.ts";

export interface QueueIO {
  /** File content, null when there is no file yet. Throws when it cannot be read. */
  read(): string | null;
  /** Replace the whole file. */
  replace(text: string): void;
}

export const DAMAGED_DIAGNOSTIC =
  "node: queue file unreadable or damaged, starting with an empty queue";
export const WRITE_DIAGNOSTIC = "node: queue file could not be written, queue kept in memory";

const REPORT_KEYS = ["charging", "id", "t", "zone"];

function parseReport(value: unknown): SentinelReport | null {
  if (typeof value !== "object" || value === null) return null;
  const o = value as Record<string, unknown>;
  if (Object.keys(o).sort().join() !== REPORT_KEYS.join()) return null;
  const { charging, t, id, zone } = o;
  if (typeof charging !== "boolean" || typeof t !== "number" || !Number.isFinite(t)) return null;
  if (typeof id !== "string" || typeof zone !== "string") return null;
  return { charging, t, id, zone };
}

function parseEntry(line: string): QueuedReport | null {
  const o: unknown = JSON.parse(line);
  if (typeof o !== "object" || o === null) return null;
  const { kind, report } = o as Record<string, unknown>;
  const parsed = parseReport(report);
  if (parsed === null || (kind !== "beat" && kind !== "change")) return null;
  return { kind, report: parsed };
}

export class ReportQueue {
  private items: QueuedReport[] = [];
  private warnedWrite = false;

  private readonly io: QueueIO;
  private readonly maxReports: number;
  private readonly warn: (line: string) => void;

  private constructor(io: QueueIO, maxReports: number, warn: (line: string) => void) {
    this.io = io;
    this.maxReports = maxReports;
    this.warn = warn;
  }

  static load(io: QueueIO, maxReports: number, warn: (line: string) => void): ReportQueue {
    const queue = new ReportQueue(io, Math.max(1, Math.floor(maxReports)), warn);
    try {
      const text = io.read();
      const lines = (text ?? "").split("\n").filter((l) => l.trim() !== "");
      const entries = lines.map(parseEntry);
      if (entries.some((e) => e === null)) throw new Error("damaged");
      queue.items = entries as QueuedReport[];
      queue.enforce();
    } catch {
      queue.items = [];
      warn(DAMAGED_DIAGNOSTIC);
    }
    return queue;
  }

  get size(): number {
    return this.items.length;
  }

  /** The queued entries, oldest first. */
  entries(): readonly QueuedReport[] {
    return [...this.items];
  }

  push(entry: QueuedReport): void {
    this.items.push(entry);
    this.enforce();
    this.persist();
  }

  /** Remove and return the oldest entry. */
  shift(): QueuedReport | undefined {
    const first = this.items.shift();
    if (first !== undefined) this.persist();
    return first;
  }

  private enforce(): void {
    while (this.items.length > this.maxReports) {
      const beat = this.items.findIndex((e) => e.kind === "beat");
      this.items.splice(beat < 0 ? 0 : beat, 1);
    }
  }

  private persist(): void {
    const text = this.items.map((e) => JSON.stringify(e)).join("\n");
    try {
      this.io.replace(text === "" ? "" : `${text}\n`);
    } catch {
      if (!this.warnedWrite) this.warn(WRITE_DIAGNOSTIC);
      this.warnedWrite = true;
    }
  }
}
