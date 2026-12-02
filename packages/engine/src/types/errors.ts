import type { Unit } from "./fact.js";
import type { Bin } from "./witness.js";
import type { FamilyId } from "./zone.js";

/** A typed failure. The engine returns these as values and throws nothing (Requirement 1.8). */
export type EngineError =
  | { readonly code: "non_finite_input"; readonly path: string }
  | { readonly code: "out_of_range"; readonly path: string; readonly unit: Unit }
  | { readonly code: "duplicate_family"; readonly family: FamilyId }
  | {
      readonly code: "incomplete_descriptor";
      readonly family: FamilyId;
      readonly missing: readonly string[];
    }
  | { readonly code: "unknown_family"; readonly family: FamilyId }
  | { readonly code: "too_late"; readonly family: FamilyId; readonly bin: Bin }
  | { readonly code: "invalid_settings"; readonly path: string; readonly reason: string };

export type EngineResult<T> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: EngineError };
