import { useEffect, useReducer, useState, type ReactElement } from "react";
import { zoneName } from "../copy/zone-name.js";
import { useLanguage } from "../i18n/LanguageContext.js";
import type { ZoneAnchor } from "./countries.js";
import { LABEL_HEIGHT_PX, labelWidth, visibleLabels, type LabelBox } from "./labels.js";
import type { MapLike } from "./map-types.js";

/**
 * Zone names as HTML, positioned with map.project and refreshed on `move`.
 * Only the anchors given are drawn, so bare land never gets a name. Where two names collide the one
 * of the higher `rank` stays; the other is hidden (still in the page, so a reader sees it). Checked on `moveend`.
 */
export function ZoneLabels(props: {
  readonly map: MapLike;
  readonly anchors: readonly ZoneAnchor[];
  readonly rank?: Readonly<Record<string, number>>;
}): ReactElement {
  const { map, anchors } = props;
  const { language } = useLanguage();
  const name = (a: ZoneAnchor): string => zoneName(a.zone, language, a.name);
  const [, refresh] = useReducer((n: number) => n + 1, 0);
  const [shown, setShown] = useState<ReadonlySet<string> | null>(null);
  useEffect(() => {
    const move = (): void => refresh();
    const settle = (): void => {
      const boxes: LabelBox[] = anchors.map((a) => {
        const { x, y } = map.project([a.lng, a.lat]);
        return {
          id: a.zone,
          x,
          y,
          w: labelWidth(name(a)),
          h: LABEL_HEIGHT_PX,
          rank: props.rank?.[a.zone] ?? 0,
        };
      });
      setShown(new Set(visibleLabels(boxes).map((b) => b.id)));
    };
    settle();
    map.on("move", move);
    map.on("moveend", settle);
    return () => {
      map.off?.("move", move);
      map.off?.("moveend", settle);
    };
  }, [map, anchors, props.rank, language]);
  return (
    <div className="zone-labels" aria-hidden="true">
      {anchors.map((a) => {
        const { x, y } = map.project([a.lng, a.lat]);
        return (
          <span
            key={a.zone}
            className="zone-label"
            data-zone={a.zone}
            hidden={shown !== null && !shown.has(a.zone)}
            style={{
              position: "absolute",
              left: x,
              top: y,
              pointerEvents: "none",
              transform: "translate(-50%, -50%)",
            }}
          >
            {name(a)}
          </span>
        );
      })}
    </div>
  );
}
