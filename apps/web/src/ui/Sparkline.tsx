import type { ReactElement } from "react";

const W = 240;
const H = 48;

/** A line over time with an optional dashed reference. Null values are gaps. Inline SVG. */
export function Sparkline(props: {
  readonly values: readonly (number | null)[];
  readonly reference?: number | null;
  readonly summary: string;
}): ReactElement {
  const nums = props.values.filter((v): v is number => v !== null);
  const ref = props.reference ?? null;
  const all = ref === null ? nums : [...nums, ref];
  const lo = Math.min(...all, 0);
  const hi = Math.max(...all, 1e-9);
  const x = (i: number): number =>
    props.values.length <= 1 ? 0 : (i / (props.values.length - 1)) * W;
  const y = (v: number): number => H - 2 - ((v - lo) / (hi - lo || 1)) * (H - 4);
  let d = "";
  let pen = false;
  props.values.forEach((v, i) => {
    if (v === null) {
      pen = false;
      return;
    }
    d += `${pen ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`;
    pen = true;
  });
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      width="100%"
      height={H}
      role="img"
      aria-label={props.summary}
      preserveAspectRatio="none"
    >
      {ref !== null && (
        <line x1="0" x2={W} y1={y(ref)} y2={y(ref)} stroke="var(--signal)" strokeDasharray="4 3" />
      )}
      <path d={d} fill="none" stroke="var(--light)" strokeWidth="1.5" />
    </svg>
  );
}
