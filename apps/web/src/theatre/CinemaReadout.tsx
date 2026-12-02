import { useMemo, type ReactElement } from "react";
import { useBundle } from "../data/BundleContext.js";
import { buildRailSnapshot, levelWord, orderRail } from "../rail/order.js";

/**
 * What cinema mode keeps besides the map and the clock: the selected zone's level in words and the
 * credit lines. Hidden by CSS unless the page root has the cinema class. Holds no state.
 */
export function CinemaReadout(): ReactElement {
  const { bundle, selectedBin, selectedZone } = useBundle();
  const zone = useMemo(
    () => selectedZone ?? orderRail(buildRailSnapshot(bundle, selectedBin))[0]?.zone ?? null,
    [selectedZone, bundle, selectedBin],
  );
  const result = zone === null ? undefined : bundle.results[zone]?.[String(selectedBin)];
  return (
    <div className="cinema-readout" data-theatre="cinema-readout">
      {zone !== null && (
        <p className="cinema-level">
          {zone}: {result === undefined ? "No data" : levelWord(result.level)}
        </p>
      )}
      <ul className="cinema-credits">
        {bundle.creditLines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </div>
  );
}
