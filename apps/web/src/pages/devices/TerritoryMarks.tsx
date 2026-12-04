import { useMemo, type ReactElement } from "react";
import { useLanguage } from "../../i18n/LanguageContext.js";

import type { Presence, TerritoryNode } from "./territory-types.js";

type Point = readonly [number, number];

function colocated(nodes: readonly TerritoryNode[]) {
  const groups = new Map<string, number[]>();
  nodes.forEach((node, i) => {
    if (node.locationPrecision === "approximate-cell") return;
    const key = `${node.locationPrecision}:${node.longitude}:${node.latitude}`;
    const list = groups.get(key);
    if (list) list.push(i);
    else groups.set(key, [i]);
  });
  return [...groups.values()];
}

export function TerritoryMarks(props: {
  readonly nodes: readonly TerritoryNode[];
  readonly place: (n: TerritoryNode) => Point;
  readonly statuses: readonly Presence[];
  readonly selectedNode: string | null;
  readonly onSelect: (id: string) => void;
}): ReactElement {
  const { t } = useLanguage();
  const groups = useMemo(() => colocated(props.nodes), [props.nodes]);
  const visible = (i: number) => props.statuses[i] !== "unknown";
  const ordered = [...groups].sort((a, b) => Number(a.some(visible)) - Number(b.some(visible)));
  return (
    <g>
      {ordered.map((group) => {
        const current = group.findIndex((i) => props.nodes[i]?.id === props.selectedNode);
        const i = group[Math.max(0, current)]!;
        const node = props.nodes[i]!;
        const selected = current >= 0;
        const [x, y] = props.place(node);
        const station = node.locationPrecision === "published-station";
        const label = `${node.label ?? node.id}${group.length > 1 ? ` · ${t("{count} observations share this location", { count: group.length })}` : ""}`;
        const activate = () =>
          props.onSelect(props.nodes[group[(current + 1) % group.length]!]!.id);
        return (
          <g
            key={group[0]}
            data-selected={selected}
            data-pickable="true"
            role="button"
            aria-label={label}
            tabIndex={selected ? 0 : -1}
            className="territory-mark"
            onClick={activate}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                activate();
              }
            }}
          >
            <title>{label}</title>
            {selected && <circle className="territory-focus" cx={x} cy={y} r={8} />}
            {station && <line className="territory-stem" x1={x} x2={x} y1={y} y2={y} />}
            <circle className="territory-hit" cx={x} cy={y} r={station ? 9 : 4} />
            {visible(i) && (
              <circle
                className="territory-light-halo"
                cx={x}
                cy={y}
                r={station ? 5 : 2.8}
                data-state={props.statuses[i]}
              />
            )}
            {[...group]
              .sort((a, b) => Number(visible(a)) - Number(visible(b)))
              .map((j) => {
                const device = props.nodes[j]!;
                return (
                  <circle
                    key={device.id}
                    className="territory-light"
                    data-device-id={device.id}
                    cx={x}
                    cy={y}
                    r={visible(j) ? (station ? 3 : 1.5) : 0.65}
                    data-state={props.statuses[j]}
                  />
                );
              })}
          </g>
        );
      })}
    </g>
  );
}
