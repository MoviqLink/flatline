import { useMemo, type ReactElement } from "react";
import type { BeaconCell } from "@flatline/catalog-types";
import type { CountryFeature } from "../../map/countries.js";
import { change, nearbyLinks } from "./area-network.js";

type Ring = readonly (readonly number[])[];
function geometry(cells: readonly BeaconCell[], feature?: CountryFeature) {
  const lat = cells.map((c) => c.lat),
    lon = cells.map((c) => c.lon);
  const midY = (Math.min(...lat) + Math.max(...lat)) / 2;
  const midX = (Math.min(...lon) + Math.max(...lon)) / 2;
  const cos = Math.max(0.1, Math.cos((midY * Math.PI) / 180));
  const scale = Math.min(
    558 / Math.max(3, (Math.max(...lon) - Math.min(...lon)) * cos),
    248 / Math.max(3, Math.max(...lat) - Math.min(...lat)),
  );
  const xy = (x: number, y: number) =>
    [300 + (x - midX) * cos * scale, 145 - (y - midY) * scale] as const;
  const geo = feature?.geometry;
  const polygons = (
    geo?.type === "MultiPolygon"
      ? geo.coordinates
      : geo?.type === "Polygon"
        ? [geo.coordinates]
        : []
  ) as Ring[][];
  const path = polygons
    .flatMap((poly) =>
      poly.map(
        (ring) =>
          ring
            .map((coord, i) => {
              const [x, y] = xy(coord[0]!, coord[1]!);
              return `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
            })
            .join("") + "Z",
      ),
    )
    .join("");
  return { points: cells.map((c) => xy(c.lon, c.lat)), path, links: nearbyLinks(cells) };
}

const shapes = {
  lower: "M0 6L-6 -4H6Z",
  higher: "M0 -6L-6 4H6Z",
  same: "M-4 -4H4V4H-4Z",
  unknown: "M0 -5L5 0L0 5L-5 0Z",
};
export function AreaPlot(props: {
  readonly cells: readonly BeaconCell[];
  readonly feature: CountryFeature | undefined;
  readonly now: ReadonlyMap<string, number> | null;
  readonly before: ReadonlyMap<string, number> | null;
  readonly summary: string;
  readonly label: (c: BeaconCell) => string;
}): ReactElement {
  const model = useMemo(() => geometry(props.cells, props.feature), [props.cells, props.feature]);
  return (
    <svg className="area-plot" viewBox="0 0 600 290" role="img" aria-label={props.summary}>
      <path
        d={model.path}
        fill="var(--card)"
        stroke="var(--ink-soft)"
        fillRule="evenodd"
        vectorEffect="non-scaling-stroke"
      />
      {model.links.map(([i, j]) => {
        const [x1, y1] = model.points[i]!;
        const [x2, y2] = model.points[j]!;
        return (
          <line
            key={`${i}-${j}`}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke="var(--signal)"
            opacity=".55"
          />
        );
      })}
      {props.cells.map((c, i) => {
        const [x, y] = model.points[i]!;
        const tone = change(props.now?.get(c.cellId), props.before?.get(c.cellId));
        return (
          <path
            key={c.cellId}
            d={shapes[tone]}
            data-change={tone}
            transform={`translate(${x} ${y})`}
          >
            <title>{props.label(c)}</title>
          </path>
        );
      })}
    </svg>
  );
}
