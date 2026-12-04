import { useEffect, useMemo } from "react";
import type { ReplayBundle } from "@flatline/catalog-types";
import type { MapLike } from "./map-types.js";
import { REPLAY_HEAT, replayHeat, replayHeatReference } from "./replay-heat.js";

export function ReplayHeatLayer(props: {
  readonly map: MapLike;
  readonly bundle: ReplayBundle;
  readonly bin: number;
}): null {
  const { map, bundle, bin } = props;
  const baseline = useMemo(() => replayHeatReference(bundle), [bundle]);
  useEffect(() => {
    map.getSource(REPLAY_HEAT)?.setData(replayHeat(bundle, bin, baseline));
  }, [map, bundle, bin, baseline]);
  return null;
}
