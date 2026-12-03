import type { ReactElement } from "react";
import type { StateLevel } from "@flatline/catalog-types";

export const LEVEL_WORDS: Readonly<Record<StateLevel, string>> = {
  none: "Normal",
  watch: "Watch",
  confirmed: "Confirmed",
  no_reading: "No reading",
};

/** The level as an outlined chip: the word carries the state, the outline backs it. */
export function LevelChip(props: {
  readonly level: StateLevel;
  readonly grey?: boolean;
}): ReactElement {
  return (
    <span className="chip" data-level={props.level} data-grey={props.grey === true}>
      {props.grey === true ? `${LEVEL_WORDS[props.level]} (stale)` : LEVEL_WORDS[props.level]}
    </span>
  );
}

export function Chip(props: { readonly text: string }): ReactElement {
  return <span className="chip">{props.text}</span>;
}
