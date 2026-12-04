import { useEffect, type RefObject } from "react";
import type { Map as LibreMap } from "maplibre-gl";
import { ANGLED_PITCH } from "./atlas-camera-controls.js";
import { meshBase, meshColors as colors } from "./country-map.js";
import { createNetworkLayer, type NetworkLayer } from "./mesh/gpu-network.js";
import type { Presence, TerritoryNode } from "./territory-types.js";

interface AtlasMeshProps {
  readonly mesh: boolean;
  readonly nodes: readonly TerritoryNode[];
  readonly statuses: readonly Presence[];
  readonly dropped: ReadonlySet<number>;
  readonly selected: string | null;
}

export function useAtlasMesh({
  instance,
  network,
  angleChoice,
  ready,
  props,
  latest,
}: {
  instance: RefObject<LibreMap | null>;
  network: RefObject<NetworkLayer | null>;
  angleChoice: RefObject<number | null>;
  ready: boolean;
  props: AtlasMeshProps;
  latest: RefObject<AtlasMeshProps>;
}) {
  useEffect(() => {
    const map = instance.current;
    if (!ready || !map?.getLayer("atlas-single")) return;
    meshBase(map, props.mesh);
    if (props.mesh) {
      const p = latest.current;
      const layer = createNetworkLayer(p.nodes, p.statuses, p.dropped, p.selected, colors);
      network.current = layer;
      map.addLayer(layer);
    }
    const pitch = angleChoice.current ?? (props.mesh ? ANGLED_PITCH : 0);
    const bearing = !props.mesh && angleChoice.current === null ? 0 : map.getBearing();
    if (map.getPitch() !== pitch || map.getBearing() !== bearing)
      map.easeTo({ pitch, bearing, duration: 350 });
    return () => {
      if (network.current && instance.current === map && map.getLayer(network.current.id))
        map.removeLayer(network.current.id);
      network.current = null;
    };
  }, [ready, props.mesh, instance, network, angleChoice, latest]);
  useEffect(() => {
    network.current?.update(props.nodes, props.statuses, props.dropped, props.selected, colors);
  }, [network, props]);
}
