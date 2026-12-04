import { useMemo, useState } from "react";
import { connectionFrames, type ConnectionFrame } from "./territory-intervals.js";
import type { TerritoryNode } from "./territory-types.js";

function requestedBin(): number | null {
  const at = new URLSearchParams(location.search).get("at");
  const seconds = at ? Date.parse(at) / 1000 : NaN;
  return Number.isFinite(seconds) ? Math.floor(seconds / 300) * 300 : null;
}
export function useArchiveFrame(nodes: readonly TerritoryNode[], cutoff: number | null) {
  const [selected, setSelected] = useState<number | "latest" | null>(requestedBin);
  const frames = useMemo(() => connectionFrames(nodes, cutoff), [nodes, cutoff]);
  const frame =
    selected === "latest"
      ? (frames.at(-1) ?? null)
      : (frames.find((f) => f.from === selected) ?? null);
  const setFrame = (next: ConnectionFrame | null) =>
    setSelected(next && next.from === frames.at(-1)?.from ? "latest" : (next?.from ?? null));
  return { frames, frame, setFrame };
}
