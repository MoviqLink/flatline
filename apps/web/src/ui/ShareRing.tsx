import type { ReactElement } from "react";

/** The visible number is the text equivalent of the arc, in the caller's precision. */
export function ShareRing(props: { readonly share: number; readonly value: string }): ReactElement {
  const part = Math.max(0, Math.min(1, props.share)) * 100;
  return (
    <span className="share-ring">
      <svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">
        <circle cx="50" cy="50" r="44" />
        <circle
          cx="50"
          cy="50"
          r="44"
          pathLength="100"
          strokeDasharray={`${part} ${100 - part}`}
          transform="rotate(-90 50 50)"
        />
      </svg>
      <span className="mono">{props.value}</span>
    </span>
  );
}
