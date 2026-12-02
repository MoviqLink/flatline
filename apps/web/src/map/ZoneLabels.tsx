import { useEffect, useReducer, type ReactElement } from "react";
import type { ZoneAnchor } from "./countries.js";
import type { MapLike } from "./map-types.js";

/**
 * Zone names as HTML, positioned with map.project and refreshed on `move`.
 * Only the anchors given are drawn, so bare land never gets a name.
 */
export function ZoneLabels(props: {
  readonly map: MapLike;
  readonly anchors: readonly ZoneAnchor[];
}): ReactElement {
  const { map, anchors } = props;
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    const handler = (): void => refresh();
    map.on("move", handler);
    return () => map.off?.("move", handler);
  }, [map]);
  return (
    <div className="zone-labels" aria-hidden="true">
      {anchors.map((a) => {
        const { x, y } = map.project([a.lng, a.lat]);
        return (
          <span
            key={a.zone}
            className="zone-label"
            data-zone={a.zone}
            style={{
              position: "absolute",
              left: x,
              top: y,
              pointerEvents: "none",
              transform: "translate(-50%, -50%)",
            }}
          >
            {a.name}
          </span>
        );
      })}
    </div>
  );
}
