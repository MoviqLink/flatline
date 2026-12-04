import { memo, useMemo, type ReactElement } from "react";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { useCountryRegions, type Coord } from "./country-regions.js";
import { countRegionalSignals, type LocatedSignal } from "./region-signals.js";
import "./country-basemap.css";

type Project = (longitude: number, latitude: number) => Coord;
export const CountryBasemap = memo(function CountryBasemap({
  zone,
  project,
  clipId,
  signals,
}: {
  readonly zone: string;
  readonly project: Project;
  readonly clipId?: string | undefined;
  readonly signals?: readonly LocatedSignal[] | undefined;
}): ReactElement | null {
  const { language, t } = useLanguage();
  const regions = useCountryRegions(zone);
  const counts = useMemo(
    () => (regions.length && signals ? countRegionalSignals(regions, signals) : new Map()),
    [regions, signals],
  );
  const shapes = useMemo(
    () =>
      regions.map((r) => ({
        region: r,
        label: project(...r.properties.anchor),
        path: r.geometry.coordinates
          .flatMap((poly) =>
            poly.map(
              (ring) =>
                ring
                  .map(([lon, lat], i) => {
                    const [x, y] = project(lon, lat);
                    return `${i === 0 ? "M" : "L"}${x.toFixed(2)},${y.toFixed(2)}`;
                  })
                  .join("") + "Z",
            ),
          )
          .join(""),
      })),
    [regions, project],
  );
  if (!shapes.length) return null;
  const labels: Coord[] = [];
  return (
    <g className="geographic-regions" data-region-count={regions.length}>
      {clipId && (
        <defs>
          <clipPath id={clipId} clipPathUnits="userSpaceOnUse">
            {shapes.map(({ region, path }) => (
              <path key={region.id} d={path} clipRule="evenodd" />
            ))}
          </clipPath>
        </defs>
      )}
      {shapes.map(({ region, path }) => {
        const count = counts.get(region.id);
        return (
          <path
            key={region.id}
            className="geographic-region"
            data-region={region.id}
            data-reporting={count?.reporting}
            data-quiet={count?.quiet}
            d={path}
            fillRule="evenodd"
          >
            <title>
              {region.properties[language]}
              {count &&
                " · " +
                  t("{on} reporting · {off} silent · {unknown} unknown", {
                    on: count.reporting,
                    off: count.quiet,
                    unknown: count.unknown,
                  })}
            </title>
          </path>
        );
      })}
      {shapes.map(({ region, label }) => {
        if (labels.some(([x, y]) => Math.abs(label[0] - x) < 28 && Math.abs(label[1] - y) < 13))
          return null;
        labels.push(label);
        return (
          <text
            key={region.id}
            x={label[0]}
            y={label[1]}
            className="geographic-label"
            textAnchor="middle"
          >
            <title>{region.properties[language]}</title>
            {region.properties.short}
          </text>
        );
      })}
    </g>
  );
});
