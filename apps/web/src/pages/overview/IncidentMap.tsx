import { useEffect, useState, type ReactElement } from "react";
import type { StateLevel } from "@flatline/catalog-types";
import { zoneName } from "../../copy/zone-name.js";
import { useFetch } from "../../data/FetchContext.js";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { anchorOf, fetchCountries, type CountryFeature } from "../../map/countries.js";
import { LEVEL_WORDS } from "../../ui/Chip.js";

const WIDTH = 1000;
const HEIGHT = 500;
type Ring = readonly (readonly [number, number])[];
type Point = readonly [number, number];

const project = (lon: number, lat: number): Point => [
  ((lon + 180) * WIDTH) / 360,
  ((90 - lat) * HEIGHT) / 180,
];

function shape(feature: CountryFeature) {
  const { type, coordinates } = feature.geometry;
  const polygons = (
    type === "Polygon" ? [coordinates] : type === "MultiPolygon" ? coordinates : []
  ) as Ring[][];
  const path = polygons
    .flat()
    .filter((ring) => ring.length > 2)
    .map(
      (ring) =>
        ring
          .map(([lon, lat], index) => {
            const [x, y] = project(lon, lat);
            return (index === 0 ? "M" : "L") + x.toFixed(1) + " " + y.toFixed(1);
          })
          .join("") + "Z",
    )
    .join("");
  const anchor = anchorOf(feature);
  return {
    code: feature.properties.iso2,
    path,
    point: anchor ? project(anchor.lng, anchor.lat) : null,
  };
}

export function IncidentMap({
  levels,
  selected,
  onSelect,
}: {
  readonly levels: ReadonlyMap<string, StateLevel>;
  readonly selected: string | null;
  readonly onSelect: (code: string) => void;
}): ReactElement {
  const { t, language } = useLanguage();
  const fetchImpl = useFetch();
  const [shapes, setShapes] = useState<ReturnType<typeof shape>[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let alive = true;
    void fetchCountries(fetchImpl).then(
      (collection) => {
        if (alive) setShapes(collection.features.map(shape));
      },
      () => {
        if (alive) setFailed(true);
      },
    );
    return () => {
      alive = false;
    };
  }, [fetchImpl]);
  return (
    <figure className="incident-map">
      {shapes ? (
        <svg viewBox="0 0 1000 500" aria-label={t("World map of monitored countries")}>
          <g className="incident-graticule" aria-hidden="true">
            {[125, 250, 375, 500, 625, 750, 875].map((x) => (
              <path key={x} d={"M" + x + " 0v500"} />
            ))}
            {[83.33, 166.67, 250, 333.33, 416.67].map((y) => (
              <path key={y} d={"M0 " + y + "h1000"} />
            ))}
          </g>
          <g className="incident-land" aria-hidden="true" fillRule="evenodd">
            {shapes.map(({ code, path }, index) => (
              <path key={code + index} d={path} />
            ))}
          </g>
          <g fillRule="evenodd">
            {shapes.flatMap(({ code, path, point }) => {
              const level = levels.get(code);
              if (level === undefined) return [];
              const label = zoneName(code, language) + " · " + t(LEVEL_WORDS[level]);
              return (
                <g
                  key={code}
                  className="incident-country"
                  data-level={level}
                  data-selected={code === selected}
                  role="button"
                  tabIndex={0}
                  aria-pressed={code === selected}
                  aria-label={label}
                  onClick={() => onSelect(code)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      onSelect(code);
                    }
                  }}
                >
                  <title>{label}</title>
                  <path d={path} />
                  {point && <circle cx={point[0]} cy={point[1]} r="2" />}
                </g>
              );
            })}
          </g>
        </svg>
      ) : (
        <p role="status">
          {t(failed ? "The world map is unavailable." : "Loading the world map…")}
        </p>
      )}
      <figcaption>
        <span>{t("Monitored countries")}</span>
        <span>Natural Earth</span>
      </figcaption>
    </figure>
  );
}
