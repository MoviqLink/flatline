import type { ArchiveWindow, Observation } from "./model.ts";

function directions(observation: Observation) {
  const metrics = observation.metrics;
  return {
    connected: metrics["atlasConnected"] === 1 || metrics["connectionEvents"] === 1,
    disconnected: metrics["atlasConnected"] === 0 || metrics["disconnectionEvents"] === 1,
  };
}

function windowsOf(observation: Observation): readonly ArchiveWindow[] {
  return (
    observation.archiveWindows ?? (observation.archiveWindow ? [observation.archiveWindow] : [])
  );
}

export function mergeProbeObservation(
  previous: Observation,
  latest: Observation,
  merged: Observation,
): Observation {
  const a = directions(previous),
    b = directions(latest);
  if ((a.connected || b.connected) && (a.disconnected || b.disconnected)) {
    delete merged.status;
    delete merged.metrics["atlasConnected"];
    merged.metrics["connectionEvents"] = 1;
    merged.metrics["disconnectionEvents"] = 1;
  }
  const windows = new Map(
    [...windowsOf(previous), ...windowsOf(latest)].map((window) => [
      `${window.startAt}:${window.endAt}`,
      window,
    ]),
  );
  if (windows.size > 1) {
    const ordered = [...windows.values()].sort(
      (a, b) => a.startAt - b.startAt || a.endAt - b.endAt,
    );
    merged.archiveWindow = ordered[0]!;
    merged.archiveWindows = ordered;
  }
  return merged;
}
