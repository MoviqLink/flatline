import { regionalExtremes } from "./territory-extent.js";
import { CountryBasemap } from "./CountryBasemap.js";
import { useCountryRegions } from "./country-regions.js";
import type { TerritoryNavigation } from "./territory-navigation.js";
import { useId, useMemo, type ReactElement } from "react";
import type { AreaLayer } from "./territory-area.js";
import { useLanguage } from "../../i18n/LanguageContext.js";
import type { CountryFeature } from "../../map/countries.js";
import { change } from "./area-network.js";
import { TerritoryEdges } from "./TerritoryEdges.js";
import { TerritoryMarks } from "./TerritoryMarks.js";
import { viewTransform } from "./territory-camera.js";
import type { Presence, TerritoryNode } from "./territory-types.js";
import { nodeLinks, territoryLayout, TERRITORY_H, TERRITORY_W } from "./territory-layout.js";

const symbol = { reporting: "●", quiet: "▼", unknown: "◇", higher: "▲", lower: "▼", same: "■" };

export function TerritoryPlot(props: {
  readonly zone: string;
  readonly feature: CountryFeature | undefined;
  readonly nodes: readonly TerritoryNode[];
  readonly areas: AreaLayer;
  readonly statuses: readonly Presence[];
  readonly dropping: ReadonlySet<number>;
  readonly selectedNode: string | null;
  readonly navigation: TerritoryNavigation;
  readonly onSelect: (id: string) => void;
}): ReactElement {
  const { t } = useLanguage();
  const id = useId();
  const regions = useCountryRegions(props.zone);
  const clip = regions.length > 0 ? `${id}-country` : undefined;
  const { nodes, areas } = props;
  const { whole, focus } = props.navigation;
  const extremes = useMemo(() => regionalExtremes(regions), [regions]);
  const layout = useMemo(
    () =>
      territoryLayout(
        props.feature,
        [...nodes, ...areas.cells.map((c) => ({ longitude: c.lon, latitude: c.lat })), ...extremes],
        whole,
        focus,
      ),
    [props.feature, nodes, areas.cells, extremes, whole, focus],
  );
  const signals = useMemo(
    () =>
      nodes.flatMap(({ longitude, latitude, locationPrecision }, i) =>
        locationPrecision === "approximate-cell"
          ? []
          : [{ longitude, latitude, status: props.statuses[i] ?? "unknown" }],
      ),
    [nodes, props.statuses],
  );
  const links = useMemo(() => nodeLinks(nodes), [nodes]);
  if (layout === null) return <p>{t("Country outline unavailable.")}</p>;
  const camera = props.navigation.camera;
  const view = viewTransform(camera.angle, camera.tilt, camera.zoom, camera);
  const point = (n: TerritoryNode) => layout.xy(n.longitude, n.latitude);
  const squares = nodes.filter((n) => n.locationPrecision === "approximate-cell");
  return (
    <svg
      className="territory-plot"
      viewBox={`0 0 ${TERRITORY_W} ${TERRITORY_H}`}
      role="group"
      aria-labelledby={id}
      {...props.navigation.controls}
    >
      <title id={id}>{t("Country map with public stations and aggregate cells")}</title>
      {!clip && (
        <g transform={`translate(0 ${view.rise}) ${view.flat}`}>
          <path className="territory-depth" d={layout.path} fillRule="evenodd" />
        </g>
      )}
      <g transform={view.flat}>
        {clip ? (
          <CountryBasemap zone={props.zone} project={layout.xy} clipId={clip} signals={signals} />
        ) : (
          <path className="territory-ground" d={layout.path} fillRule="evenodd" />
        )}
      </g>
      <g transform={view.flat} clipPath={clip ? `url(#${clip})` : undefined}>
        {squares.map((n) => {
          const [x, y] = point(n);
          const size = layout.radius(n.precisionKm ?? 100);
          return (
            <rect
              className="territory-area territory-archive"
              key={n.id}
              data-selected={n.id === props.selectedNode}
              data-pickable="true"
              onClick={() => props.onSelect(n.id)}
              x={x - size / 2}
              y={y - size / 2}
              width={size}
              height={size}
            >
              <title>{n.label ?? n.family}</title>
            </rect>
          );
        })}
        {areas.cells.map((c) => {
          const [x, y] = layout.xy(c.lon, c.lat);
          const size = layout.radius(c.cellSizeKm);
          return (
            <rect
              className="territory-area"
              key={c.cellId}
              x={x - size / 2}
              y={y - size / 2}
              width={size}
              height={size}
              data-state={change(areas.current?.get(c.cellId), areas.previous?.get(c.cellId))}
            />
          );
        })}
        <TerritoryEdges
          areas={areas}
          nodes={nodes}
          links={links}
          dropping={props.dropping}
          project={layout.xy}
        />
      </g>
      {areas.cells.map((cell) => {
        const [x, y] = view.place(layout.xy(cell.lon, cell.lat));
        const count = areas.current?.get(cell.cellId);
        const tone = change(count, areas.previous?.get(cell.cellId));
        return (
          <text key={cell.cellId} className="territory-glyph" data-state={tone} x={x} y={y}>
            <title>{t("RIPE Atlas area {cell}", { cell: cell.cellId })}</title>
            {symbol[tone]}
          </text>
        );
      })}
      <TerritoryMarks
        nodes={nodes}
        place={(n) => view.place(point(n))}
        statuses={props.statuses}
        selectedNode={props.selectedNode}
        onSelect={props.onSelect}
      />
    </svg>
  );
}
