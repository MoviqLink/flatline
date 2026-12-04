import type { CameraSeed } from "./atlas-camera.js";
import { useTerritoryArchive } from "./useTerritoryArchive.js";
import { countryHasRemoteAreas } from "./territory-extent.js";
import { useArchiveFrame } from "./useArchiveFrame.js";
import { useEffect, useMemo, useState, type ReactElement } from "react";
import type { ReplayBundle } from "@flatline/catalog-types";
import { useLanguage } from "../../i18n/LanguageContext.js";
import type { CountryFeature } from "../../map/countries.js";
import { utcStamp } from "../../ui/time.js";
import { useTerritoryNavigation } from "./territory-navigation.js";
import type { TerritoryNode } from "./territory-types.js";
import { TerritoryTimeline } from "./TerritoryTimeline.js";
import {
  archiveTimes,
  defaultArchiveTime,
  exactObservationTime,
} from "./territory-observations.js";
import { TerritoryBoard } from "./TerritoryBoard.js";
import { TerritoryReading } from "./TerritoryReading.js";
import { EMPTY_AREAS, territoryAreas } from "./territory-area.js";
export function TerritoryViews(props: {
  readonly zone: string;
  readonly feature: CountryFeature | undefined;
  readonly referenceStations: readonly TerritoryNode[];
  readonly bundle: ReplayBundle | null;
  readonly showArchiveDate?: boolean;
  readonly compact?: boolean;
  readonly entryCamera?: CameraSeed | undefined;
  readonly onReadingTime: ((at: number | null) => void) | undefined;
}): ReactElement {
  const { t } = useLanguage();
  const { inventory, loading } = useTerritoryArchive(props.zone);
  const [areaAt, setAreaAt] = useState<number | null>(null);
  const [station, setStation] = useState<string | null>(null);
  const [observation, setObservation] = useState<number | null>(null);
  const [chosen, setChosen] = useState<boolean | null>(null);
  const areas = chosen ?? (!loading && inventory === null);
  const navigation = useTerritoryNavigation();
  const { individuals, cells } = useMemo(() => {
    const saved = inventory?.nodes ?? [];
    const nodes = saved.some((node) => node.locationPrecision === "published-station")
      ? saved
      : [...props.referenceStations, ...saved];
    return {
      individuals: nodes.filter((node) => node.locationPrecision !== "approximate-cell"),
      cells: nodes.filter((node) => node.locationPrecision === "approximate-cell"),
    };
  }, [inventory, props.referenceStations]);
  const nodes = areas ? cells : individuals;
  const { frames, frame, setFrame } = useArchiveFrame(individuals, inventory?.cutoffAt ?? null);
  const visible = frame ? nodes.filter((_, i) => frame.positions.has(i)) : nodes;
  const selectedNode =
    visible.find((node) => node.id === station) ??
    visible.find((node) => node.locationPrecision === "published-probe") ??
    visible[0];
  const selectedAt =
    observation ??
    (frame
      ? (frame.eventTimes.get(nodes.indexOf(selectedNode!)) ?? null)
      : defaultArchiveTime(selectedNode, archiveTimes(selectedNode ? [selectedNode] : [])));
  const bins: readonly number[] = props.bundle?.bins ?? [];
  const selectedIndex = areaAt === null ? -1 : bins.indexOf(areaAt);
  const index = selectedIndex < 0 ? Math.max(0, bins.length - 1) : selectedIndex;
  const reading = useMemo(
    () => territoryAreas(props.bundle, props.zone, index),
    [props.bundle, props.zone, index],
  );
  const currentTime = areas
    ? reading.time
    : (frame?.until ?? exactObservationTime(selectedNode, selectedAt));
  useEffect(() => props.onReadingTime?.(currentTime), [props.onReadingTime, currentTime]);
  const selectNode = (id: string) => {
    setStation(id);
    const at = nodes.findIndex((node) => node.id === id);
    const point = frame ? frame.positions.get(at) : nodes[at];
    const island = point && countryHasRemoteAreas(props.feature, [point]);
    if (island || navigation.focus || navigation.whole) navigation.focusOn(island ? point : null);
    setObservation(frame?.eventTimes.get(at) ?? null);
  };
  const toggleAreas = (value: boolean) => {
    setChosen(value);
    setFrame(null);
    navigation.reset();
    setStation(null);
    setObservation(null);
  };
  return (
    <>
      {props.showArchiveDate && inventory && (
        <time className="small" dateTime={new Date(inventory.cutoffAt * 1000).toISOString()}>
          {t("Archive cut-off: {time}", { time: utcStamp(inventory.cutoffAt) })}
        </time>
      )}
      <TerritoryBoard
        zone={props.zone}
        feature={props.feature}
        nodes={nodes}
        areas={areas ? reading.layer : EMPTY_AREAS}
        areaControls={
          areas && bins.length > 0 ? (
            <TerritoryReading
              reading={reading}
              bins={bins}
              index={index}
              onIndex={(i) => setAreaAt(bins[i] ?? null)}
            />
          ) : null
        }
        showAreas={areas}
        offerInventory={loading || inventory !== null}
        compact={props.compact ?? false}
        selectedAt={selectedAt}
        frames={frames}
        frame={frame}
        onFrame={(value) => {
          setFrame(value);
          setObservation(null);
        }}
        selectedNode={selectedNode?.id ?? null}
        navigation={navigation}
        entryCamera={props.entryCamera}
        onSelect={selectNode}
        onToggleAreas={toggleAreas}
      />
      {!props.compact &&
        (selectedNode ? (
          <details className="node-history">
            <summary>{t("Device observations")}</summary>
            <TerritoryTimeline
              zone={props.zone}
              nodes={visible}
              node={selectedNode}
              at={selectedAt}
              cutoffAt={inventory?.cutoffAt ?? null}
              onTime={setObservation}
              onNode={selectNode}
            />
          </details>
        ) : (
          <p className="small">
            {t(
              loading
                ? "Loading device inventory…"
                : "No device observations available for this country.",
            )}
          </p>
        ))}
    </>
  );
}
