import type { ReactElement } from "react";

import { useLanguage } from "../i18n/LanguageContext.js";
import { localNumeral } from "../i18n/translate.js";

const W = 240;
const DEFAULT_HEIGHT = 68;
const MARGIN = 0.15;

/** A line over time with an optional dashed reference. Nulls between published values are joined; a long gap lifts the pen. Inline SVG. */
export function Sparkline(props: {
  readonly values: readonly (number | null)[];
  readonly reference?: number | null;
  readonly summary: string;
  readonly unit?: string;
  /** Height in pixels; the small chart of a card when not given. */
  readonly height?: number;
  /** Draw from the lowest value shown instead of from zero, so that the shape of a day is seen. */
  readonly fromLowest?: boolean;
}): ReactElement {
  const { language, t } = useLanguage();
  const H = props.height ?? DEFAULT_HEIGHT;
  const nums = props.values.filter((v): v is number => v !== null);
  const ref = props.reference ?? null;
  const all = ref === null ? nums : [...nums, ref];
  const peak = all.length ? Math.max(...all) : 0;
  // From the lowest value, a margin below it keeps the line off the edge.
  const least = Math.min(...all, peak);
  const lo =
    props.fromLowest && peak > least ? least - (peak - least) * MARGIN : Math.min(least, 0);
  const hi = peak === lo ? lo + 1 : peak;
  const tick = (v: number) =>
    localNumeral(language, v.toLocaleString("en-US", { maximumFractionDigits: 1 }));
  const unit = props.unit;
  const axis =
    unit && all.length
      ? t(" Scale from {low} to {high} {unit}.", { low: tick(lo), high: tick(hi), unit })
      : "";
  const x = (i: number): number =>
    props.values.length <= 1 ? 0 : (i / (props.values.length - 1)) * W;
  const y = (v: number): number => H - 2 - ((v - lo) / (hi - lo || 1)) * (H - 4);
  // Consecutive published values are joined. The pen lifts only across a gap more than twice
  // the smallest distance between two values: a series of one value every 15 minutes is one line.
  const at = props.values.flatMap((v, i) => (v === null ? [] : [i]));
  const step = Math.min(...at.slice(1).map((i, k) => i - (at[k] as number)));
  let d = "";
  at.forEach((i, k) => {
    const lift = k === 0 || i - (at[k - 1] as number) > 2 * step;
    d += `${lift ? "M" : "L"}${x(i).toFixed(1)} ${y(props.values[i] as number).toFixed(1)}`;
  });
  return (
    <div className="spark-plot">
      {unit && all.length > 0 && (
        <span className="spark-scale mono" aria-hidden="true">
          <span>
            {tick(hi)} {unit}
          </span>
          <span>
            {tick(lo)} {unit}
          </span>
        </span>
      )}
      <svg
        viewBox={`0 0 ${W} ${H}`}
        width="100%"
        height={H}
        role="img"
        aria-label={props.summary + axis}
        preserveAspectRatio="none"
      >
        {ref !== null && (
          <line
            x1="0"
            x2={W}
            y1={y(ref)}
            y2={y(ref)}
            stroke="var(--signal)"
            strokeDasharray="4 3"
          />
        )}
        {at.length === 1 && <circle cx={x(at[0]!)} cy={y(nums[0]!)} r="2" fill="var(--light)" />}
        <path
          vectorEffect="non-scaling-stroke"
          d={d}
          fill="none"
          stroke="var(--light)"
          strokeWidth="1.5"
        />
      </svg>
    </div>
  );
}
