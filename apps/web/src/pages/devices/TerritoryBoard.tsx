import { coincidenceGroups } from "./territory-coincidence.js";
import { countryHasRemoteAreas } from "./territory-extent.js";
import { useCountryRegions } from "./country-regions.js";
import { TerritoryModes } from "./TerritoryModes.js";
import type { ConnectionFrame } from "./territory-intervals.js";
import { useMemo, type ReactElement } from "react";
import type { CountryFeature } from "../../map/countries.js";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { utcStamp } from "../../ui/time.js";
import { TerritoryLegend } from "./TerritoryControls.js";
import { DeviceViewport } from "./DeviceViewport.js";
import type { CameraSeed } from "./atlas-camera.js";
import type { AreaLayer } from "./territory-area.js";
import { archiveTime, lightState } from "./territory-layout.js";
import type { TerritoryNavigation } from "./territory-navigation.js";
import type { Presence, TerritoryNode } from "./territory-types.js";

export function TerritoryBoard(props: {
  readonly zone: string;
  readonly entryCamera?: CameraSeed | undefined;
  readonly feature: CountryFeature | undefined;
  readonly nodes: readonly TerritoryNode[];
  readonly areas: AreaLayer;
  readonly areaControls: ReactElement | null;
  readonly showAreas: boolean;
  readonly initialMesh?: boolean;
  readonly archiveCutoff?: number | undefined;
  readonly offerInventory: boolean;
  readonly compact: boolean;
  readonly frames: readonly ConnectionFrame[];
  readonly frame: ConnectionFrame | null;
  readonly onFrame: (frame: ConnectionFrame | null) => void;
  readonly selectedAt: number | null;
  readonly selectedNode: string | null;
  readonly navigation: TerritoryNavigation;
  readonly onSelect: (id: string) => void;
  readonly onToggleAreas: (value: boolean) => void;
}): ReactElement {
  const { t } = useLanguage();
  const { archiveCutoff } = props;
  const inventoryDay = useMemo(() => {
    let latest = 0;
    for (const node of props.nodes)
      for (const event of node.observations) {
        if (event.timePrecision === "day" && event.metrics["inventoryConnected"] !== undefined)
          latest = Math.max(latest, event.observedAt);
      }
    return latest || null;
  }, [props.nodes]);
  const day =
    !props.showAreas && !props.frame ? (inventoryDay ?? props.selectedAt) : props.selectedAt;
  const regions = useCountryRegions(props.zone);
  const globe = useMemo(
    () =>
      countryHasRemoteAreas(props.feature, [
        ...props.nodes,
        ...regions.map(({ properties }) => ({
          longitude: properties.anchor[0],
          latitude: properties.anchor[1],
        })),
      ]),
    [props.feature, props.nodes, regions],
  );
  const datedInventory = !props.frame && !props.showAreas && inventoryDay !== null;
  const scene = useMemo(
    () =>
      props.nodes.flatMap<{ readonly node: TerritoryNode; readonly status: Presence }>(
        (node, i) => {
          if (!props.frame) return [{ node, status: lightState(node, day, false, datedInventory) }];
          const point = props.frame.positions.get(i);
          return point
            ? [{ node: { ...node, ...point }, status: props.frame.states.get(i) ?? "unknown" }]
            : [];
        },
      ),
    [props.nodes, day, datedInventory, props.frame],
  );
  const plotNodes = useMemo(() => scene.map(({ node }) => node), [scene]);
  const statuses = useMemo(() => scene.map(({ status }) => status), [scene]);
  const dropped = useMemo(
    () =>
      new Set(props.frame ? statuses.flatMap((status, i) => (status === "quiet" ? [i] : [])) : []),
    [statuses, props.frame],
  );
  const groups = useMemo(() => coincidenceGroups(plotNodes, dropped), [plotNodes, dropped]);
  return (
    <div className="territory-board">
      {archiveCutoff !== undefined && (
        <time className="small" dateTime={new Date(archiveCutoff * 1000).toISOString()}>
          {t("Archive cut-off: {time}", { time: utcStamp(archiveCutoff) })}
        </time>
      )}
      {!props.compact && !props.initialMesh && (
        <TerritoryModes
          areas={props.showAreas}
          inventory={props.offerInventory}
          areaControls={props.areaControls}
          inventoryDate={datedInventory && day !== null ? archiveTime(props.nodes, day) : null}
          frames={props.frames}
          frame={props.frame}
          groups={groups}
          onFrame={props.onFrame}
          onToggleAreas={props.onToggleAreas}
        />
      )}
      <DeviceViewport
        initialMesh={props.initialMesh ?? false}
        entryCamera={props.entryCamera}
        at={day}
        until={props.frame?.until ?? null}
        canFitAll={globe}
        showAreas={props.showAreas}
        zone={props.zone}
        feature={props.feature}
        nodes={plotNodes}
        areas={props.areas}
        statuses={statuses}
        dropping={dropped}
        selectedNode={props.selectedNode}
        navigation={props.navigation}
        onSelect={props.onSelect}
      />
      <div className="territory-toolbar">
        <TerritoryLegend
          areas={props.showAreas}
          inventory={datedInventory || props.compact}
          events={props.frame !== null}
          compact
        />
      </div>
    </div>
  );
}
