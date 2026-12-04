import { knownNutState, parseNutEvents, parseNutObservation } from "./nut-power.ts";
import type { KnownNutObservation, NutObservation } from "./nut-power.ts";
import { NODE_SETTINGS } from "./settings.ts";

export const nutJournalPath = (snapshot: string): string => `${snapshot}.events.json`;

interface NutFileIO {
  readonly readText: (path: string) => string | null;
  readonly writeText: (path: string, text: string) => void;
}

const jsonLine = (value: NutObservation | readonly NutObservation[]): string =>
  `${JSON.stringify(value)}\n`;

export class NutFiles {
  private pending: KnownNutObservation[] = [];
  private readonly snapshot: string;
  private readonly io: NutFileIO;
  private readonly warn: (line: string) => void;

  constructor(snapshot: string, io: NutFileIO, warn: (line: string) => void) {
    this.snapshot = snapshot;
    this.io = io;
    this.warn = warn;
  }

  private recordEvent(observation: NutObservation): void {
    const limit = NODE_SETTINGS.nutJournalMaxEvents.value;
    const pending = this.pending.at(-1);
    if (
      knownNutState(observation) &&
      (pending === undefined ||
        (pending.state !== observation.state && pending.observedAt < observation.observedAt))
    ) {
      this.pending = [...this.pending, observation].slice(-limit);
    }
    if (this.pending.length === 0) return;
    const path = nutJournalPath(this.snapshot);
    const previous = this.io.readText(path);
    const events = previous === null ? [] : parseNutEvents(previous);
    if (events === null) throw new Error("not a UPS event journal");

    const next = [...events];
    for (const event of this.pending) {
      const last = next.at(-1);
      if (
        last === undefined ||
        (last.state !== event.state && last.observedAt < event.observedAt)
      ) {
        next.push(event);
      }
    }
    if (next.length !== events.length || next.length > limit) {
      // Retain pending samples if the atomic replacement failed; retry them on the next poll.
      this.io.writeText(path, jsonLine(next.slice(-limit)));
    }
    this.pending = [];
  }

  write(observation: NutObservation): void {
    const failure = "node: the local UPS status file could not be written";
    try {
      const previous = this.io.readText(this.snapshot);
      if (previous !== null && parseNutObservation(previous) === null) {
        this.warn(failure);
        return;
      }
    } catch {
      this.warn(failure);
      return;
    }

    try {
      this.recordEvent(observation);
    } catch {
      this.warn("node: the local UPS event journal could not be written");
    }
    try {
      this.io.writeText(this.snapshot, jsonLine(observation));
    } catch {
      this.warn(failure);
    }
  }
}
