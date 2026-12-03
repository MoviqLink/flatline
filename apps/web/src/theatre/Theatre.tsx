import { useEffect, type ReactElement } from "react";
import { BeaconLayersProvider } from "../beacons/layers.js";
import { FamilyCounterBar } from "../beacons/FamilyCounterBar.js";
import { LayerSwitches } from "../beacons/LayerSwitches.js";
import { useBundle } from "../data/BundleContext.js";
import { MapSlot } from "../map/MapSlot.js";
import { ZoneSheet } from "../sheet/ZoneSheet.js";
import { Rail } from "../rail/Rail.js";
import { isCinema } from "../router/cinema.js";
import { useRouter } from "../router/Router.js";
import { TimeBar } from "../timebar/TimeBar.js";
import { ReplayOverlay } from "./ReplayOverlay.js";
import { CinemaReadout } from "./CinemaReadout.js";
import { useShapeCodes } from "./use-shape-codes.js";
import type { FetchLike } from "../data/loaders.js";
import "./theatre.css";
import "./theatre-parts.css";

/** Escape leaves cinema mode by dropping `cinema=1` from the address. Nothing else changes. */
function useEscapeLeavesCinema(): void {
  const { pathname, search, navigate } = useRouter();
  const cinema = isCinema(search);
  useEffect(() => {
    if (!cinema) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== "Escape") return;
      const params = new URLSearchParams(search);
      params.delete("cinema");
      const rest = params.toString();
      navigate(rest === "" ? pathname : `${pathname}?${rest}`);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cinema, pathname, search, navigate]);
}

/**
 * The assembled theatre. DOM order is the reading order on a phone: counters and switches, map,
 * then the sheet (rail, panel), then the time bar. On a desktop the sheet's children sit over the
 * map by CSS. The rail is plain DOM, so it is on screen before the map chunk has loaded.
 */
export function Theatre(props: {
  readonly eventId: string;
  readonly fetchImpl: FetchLike;
}): ReactElement {
  const { bundle, selectedZone } = useBundle();
  const shapeCodes = useShapeCodes(props.fetchImpl);
  useEscapeLeavesCinema();
  return (
    <BeaconLayersProvider>
      <section
        className="theatre"
        data-event-id={props.eventId}
        data-kind={bundle.kind}
        data-panel-open={selectedZone !== null}
      >
        <div className="theatre-toolbar">
          <FamilyCounterBar />
          <LayerSwitches />
          {bundle.missingWitnesses.length > 0 ? (
            <p className="theatre-missing">
              Not in this replay: {bundle.missingWitnesses.join(", ")}
            </p>
          ) : null}
        </div>
        <ReplayOverlay />
        <div className="theatre-map">
          <MapSlot />
        </div>
        <div className="theatre-sheet">
          <Rail {...(shapeCodes === null ? {} : { countryCodes: shapeCodes })} />
          <ZoneSheet {...(shapeCodes === null ? {} : { shapeCodes })} />
        </div>
        <CinemaReadout />
        <TimeBar />
      </section>
    </BeaconLayersProvider>
  );
}
