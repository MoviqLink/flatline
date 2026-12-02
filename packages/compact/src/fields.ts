import type { Kind, Level } from "@flatline/engine";
import type { Origin } from "./lookup.js";

export type Size = "long" | "short";

export interface EncodeOptions {
  readonly origin: Origin;
}

export type EncodeReason =
  "hindsight_not_encoded" | "invalid_number" | "invalid_zone" | "line_too_long";

export type EncodeResult =
  | { readonly ok: true; readonly line: string }
  | { readonly ok: false; readonly reason: EncodeReason; readonly field?: string };

export type DecodeReason =
  | "unknown_version"
  | "bad_character"
  | "missing_field"
  | "repeated_field"
  | "field_out_of_order"
  | "field_out_of_range";

/** The values an Answer_Line carries. A field the line dropped is null or false. */
export interface LineFields {
  readonly formatVersion: number;
  readonly origin: Origin;
  readonly provisional: boolean;
  readonly zone: string;
  /** UTC epoch seconds, minute resolution. */
  readonly bin: number;
  readonly level: Level;
  readonly kind: Kind | null;
  readonly pOutage: number;
  /** null when the line has the no-witness mark or dropped the dark share. */
  readonly darkShare: number | null;
  readonly noWitness: boolean;
  /** null means unbounded when `intervalUpper` is set. */
  readonly intervalLower: number | null;
  readonly intervalUpper: number | null;
  readonly supportingBlocks: number | null;
  readonly since: number | null;
  readonly recovering: boolean;
}

export type DecodeResult =
  | { readonly ok: true; readonly fields: LineFields }
  | { readonly ok: false; readonly reason: DecodeReason; readonly field?: string };
