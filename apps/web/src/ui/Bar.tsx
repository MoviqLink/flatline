import type { ReactElement } from "react";

/** A thin bar for a share between 0 and 1. The figure is printed beside it by the caller. */
export function Bar(props: {
  readonly share: number | null;
  readonly label: string;
  readonly alert?: boolean;
}): ReactElement {
  const pct = props.share === null ? 0 : Math.max(0, Math.min(1, props.share)) * 100;
  return (
    <span
      className="bar"
      role="img"
      aria-label={props.label}
      data-tone={props.alert === true ? "alert" : undefined}
    >
      <span style={{ width: `${pct}%` }} />
    </span>
  );
}
