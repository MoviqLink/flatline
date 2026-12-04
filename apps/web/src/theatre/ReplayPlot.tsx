import type { ReactElement } from "react";
import { makeTimeScale } from "../charts/scale.js";
import { TraceLine } from "../charts/TraceLine.js";
import { localNumber } from "../i18n/translate.js";
import { useLanguage } from "../i18n/LanguageContext.js";
import { utcLabel } from "../time/labels.js";
import type { PowerSample } from "./power-data.js";

const FRAME = { width: 360, height: 80, left: 40, right: 354, top: 9, bottom: 56 };

interface Props {
  readonly bins: readonly number[];
  readonly bin: number;
  readonly points: readonly PowerSample[];
  readonly label: string;
  readonly unit: string;
  readonly discrete?: boolean;
}

export function ReplayPlot({ bins, bin, points, label, unit, discrete }: Props): ReactElement {
  const { language } = useLanguage();
  const { width, height, left, right, top, bottom } = FRAME;
  const scale = makeTimeScale(bins, left, right);
  const x = scale.xOf(bin) ?? left;
  const peak = Math.max(1, ...points.map(([, v]) => v ?? 0));
  const y = (v: number) => bottom - (v / peak) * (bottom - top);
  const lows = points.filter(([t]) => t <= bin).map(([t, value]) => ({ t, value }));
  const time = (t: number) => utcLabel(t).slice(0, 5);
  const format = new Intl.NumberFormat("en", { maximumFractionDigits: 0 });
  const number = (value: number): string =>
    language === "en" ? format.format(value) : localNumber(language, Math.round(value));
  return (
    <svg className="replay-plot" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label}>
      <title>{label}</title>
      <g fill="var(--ink-soft)" fontSize={10} fontFamily="var(--font-mono)">
        <text x={left - 4} y={top + 3} textAnchor="end">
          {number(peak)}
        </text>
        <text x={left - 4} y={bottom} textAnchor="end">
          0
        </text>
        <text x={left} y={height - 5}>
          {time(bins[0] ?? bin)}
        </text>
        <text x={right} y={height - 5} textAnchor="end">
          {utcLabel(bins.at(-1) ?? bin)}
        </text>
        <text x={left + 3} y={top + 11}>
          {unit}
        </text>
      </g>
      <path d={`M${left} ${top}V${bottom}H${right}`} fill="none" stroke="var(--hairline)" />
      <line
        x1={x}
        x2={x}
        y1={top}
        y2={bottom}
        stroke="var(--ink)"
        strokeDasharray="2 2"
        data-chart="replay-cursor"
        data-bin={bin}
      />
      {discrete ? (
        lows.map(({ t, value }) => {
          const at = scale.xOfTime(t);
          return at === null || value === null ? null : (
            <circle key={t} cx={at} cy={y(value)} r={2.25} fill="var(--signal)" />
          );
        })
      ) : (
        <TraceLine name="connected" points={lows} scale={scale} y={y} stroke="var(--signal)" />
      )}
    </svg>
  );
}
