import type { ReactElement } from "react";

/** A keyboard-operable switch: a native button with role="switch". Enter and Space toggle it. */
export function HindsightSwitch(props: {
  readonly on: boolean;
  readonly onChange: (on: boolean) => void;
}): ReactElement {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={props.on}
      className="chip hindsight-switch"
      onClick={() => props.onChange(!props.on)}
    >
      Hindsight curve: {props.on ? "on" : "off"}
    </button>
  );
}
