import { useMemo, type ReactElement } from "react";
import { useBundle } from "../data/BundleContext.js";
import { Figure, FigureSourcesContext } from "../figure/Figure.js";
import { DARK_SHARE_WORDING, SIMULATION_LABEL } from "../copy/copy.js";
import { zoneName } from "../copy/zone-name.js";
import { PAGE_TEXT } from "../copy/pages.js";
import { Words } from "../copy/word-rule.js";
import { buildRailSnapshot, hatchedText, levelWord, orderRail } from "../rail/order.js";
import { useFigureMode } from "../shell/figure-mode.js";
import { isWarmingUp } from "../timebar/replay-start.js";
import { zoneLabel } from "../time/labels.js";

/** Over the map, top left: place and date, the level word, since when, probability, dark share. */
export function ReplayOverlay(): ReactElement | null {
  const { bundle, selectedBin, selectedZone } = useBundle();
  const mode = useFigureMode();
  const zone = useMemo(
    () => selectedZone ?? orderRail(buildRailSnapshot(bundle, selectedBin))[0]?.zone ?? null,
    [selectedZone, bundle, selectedBin],
  );
  if (zone === null) return null;
  const result = bundle.results[zone]?.[String(selectedBin)];
  const tz = bundle.zoneTimeZones[zone] ?? bundle.timeZone;
  const shown = result !== undefined && result.witnesses.used.length > 0 && result.note === null;
  const word = shown
    ? levelWord(result.level)
    : hatchedText(result?.note, isWarmingUp(bundle, zone, selectedBin));
  const interval = result?.fusedDarkShareInterval;
  return (
    <div className="replay-overlay" data-theatre="overlay">
      <h1 className="replay-title">
        <Words text={bundle.name} />
      </h1>
      <p className="small" data-opening>
        {bundle.kind === "simulation" ? SIMULATION_LABEL : PAGE_TEXT.replay.opening}
      </p>
      <p className="display replay-place">{zoneName(zone)}</p>
      <p className="replay-level level-word" data-level={shown ? result.level : "no_reading"}>
        {word}
      </p>
      <FigureSourcesContext.Provider value="on-demand">
        {shown && (
          <>
            {result.episode.open && result.episode.openedAt !== null && (
              <p className="mono">since {zoneLabel(result.episode.openedAt, tz)}</p>
            )}
            <p>
              Probability{" "}
              <FigureSourcesContext.Provider value="value-only">
                <Figure {...result.pOutage} provisional={result.provisional} mode={mode} />
              </FigureSourcesContext.Provider>
            </p>
            <p>
              Dark share{" "}
              <Figure
                {...result.fusedDarkShare}
                unitLabel={DARK_SHARE_WORDING}
                provisional={result.provisional}
                mode={mode}
              />
              {interval !== undefined && interval.lower !== null && (
                <span className="mono small">
                  {" "}
                  ({interval.lower.value.toFixed(2)} to {interval.upper.value.toFixed(2)})
                </span>
              )}
            </p>
          </>
        )}
      </FigureSourcesContext.Provider>
    </div>
  );
}
