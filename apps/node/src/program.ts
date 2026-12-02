/**
 * The step function of the node: one reading and one clock value in, zero or one report out.
 *
 * Mains present means `charging: true`. A report holds exactly charging, t, id and zone.
 *
 * Decision on the first known reading (the tracker says `initial`): it is the starting
 * point and not a change, so it makes a Beat_Report at once, with `t` of that read. A node
 * that starts during an outage is then visible as a witness without waiting a full beat.
 * No Change_Report is made, because there is no previous known reading to differ from.
 *
 * The tracker is the only mutable part of the state. A fresh state and the same readings
 * and clock always give the same reports (Requirement 16.8).
 */
import type { SentinelReport } from "@flatline/compact";
import { DebounceTracker } from "./debounce.ts";
import type { Reading } from "./power-reader.ts";
import { NODE_SETTINGS } from "./settings.ts";

export type ReportKind = "beat" | "change";

export interface QueuedReport {
  readonly kind: ReportKind;
  readonly report: SentinelReport;
}

export interface ProgramState {
  readonly tracker: DebounceTracker;
  /** Clock value at or after which the next Beat_Report is due, or null before any report. */
  readonly nextBeatAt: number | null;
}

export interface StepInput {
  readonly reading: Reading;
  /** UTC epoch seconds of this read. */
  readonly now: number;
  readonly id: string;
  readonly zone: string;
}

export interface StepOutput {
  readonly state: ProgramState;
  readonly reports: readonly QueuedReport[];
  /** One stderr line, or null. The text holds no reading source, id or zone. */
  readonly diagnostic: string | null;
}

export const UNKNOWN_DIAGNOSTIC = "node: power reading unknown, no report made";

export function initialState(
  debounceReads: number = NODE_SETTINGS.debounceReads.value,
): ProgramState {
  return { tracker: new DebounceTracker(debounceReads), nextBeatAt: null };
}

function made(kind: ReportKind, charging: boolean, t: number, input: StepInput): QueuedReport {
  return { kind, report: { charging, t, id: input.id, zone: input.zone } };
}

export function step(state: ProgramState, input: StepInput): StepOutput {
  const { now } = input;
  if (input.reading === "unknown") {
    return { state, reports: [], diagnostic: UNKNOWN_DIAGNOSTIC };
  }
  const outcome = state.tracker.observe(input.reading, now);
  const next: ProgramState = {
    tracker: state.tracker,
    nextBeatAt: now + NODE_SETTINGS.beatSeconds.value,
  };
  if (outcome.kind === "initial") {
    const charging = outcome.reading === "present";
    return {
      state: next,
      reports: [made("beat", charging, outcome.firstReadAt, input)],
      diagnostic: null,
    };
  }
  if (outcome.kind === "change") {
    const charging = outcome.reading === "present";
    return {
      state: next,
      reports: [made("change", charging, outcome.firstReadAt, input)],
      diagnostic: null,
    };
  }
  const known = state.tracker.current;
  if (known !== null && state.nextBeatAt !== null && now >= state.nextBeatAt) {
    return {
      state: next,
      reports: [made("beat", known === "present", now, input)],
      diagnostic: null,
    };
  }
  return { state, reports: [], diagnostic: null };
}
