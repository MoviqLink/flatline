import { useEffect, type ReactElement } from "react";
import type { DeviceFamily, StateFile } from "@flatline/catalog-types";
import { BundleProvider, useBundle } from "../../data/BundleContext.js";
import { formatCount } from "../../figure/format.js";
import { useLive } from "../../live/LiveContext.js";
import { MapSlot } from "../../map/MapSlot.js";
import { Bar } from "../../ui/Bar.js";
import { Counter } from "../../ui/Counter.js";
import { LiveGate } from "../../ui/LiveState.js";
import { Notice, Skeleton } from "../../ui/Notice.js";
import { PageHead } from "../../ui/PageHead.js";
import { Section } from "../../ui/Section.js";
import { ShowAll } from "../../ui/ShowAll.js";
import { formatPercent } from "../../ui/format.js";
import { useLiveBundle } from "../overview/useLiveBundle.js";
import { FamilyNotes } from "./FamilyNotes.js";

const MAX_COUNTERS = 6;

function BeaconsOn(): ReactElement {
  const { setBeaconLayer } = useBundle();
  useEffect(() => setBeaconLayer(true), [setBeaconLayer]);
  return (
    <div className="overview-map">
      <MapSlot />
    </div>
  );
}

function BeaconMap(): ReactElement {
  const bundle = useLiveBundle(true);
  if (bundle.status === "loading" || bundle.status === "idle") return <Skeleton rows={4} />;
  if (bundle.status === "failed") return <Notice>The beacon map could not be read.</Notice>;
  return (
    <BundleProvider bundle={bundle.bundle}>
      <BeaconsOn />
      <p className="small">
        Each dot is a cell of about 100 km or more, never a single device. A cell is drawn only when
        it holds enough devices.
      </p>
    </BundleProvider>
  );
}

const shareOf = (f: DeviceFamily, zone: string): number | null => {
  const c = f.byZone[zone];
  return c === undefined || c.expected.value <= 0 ? null : c.reported.value / c.expected.value;
};

/** Lowest reporting share first. A zone with no share in any family goes last. */
export function zonesByShare(state: StateFile, families: [string, DeviceFamily][]): string[] {
  const low = (code: string): number =>
    Math.min(Infinity, ...families.map(([, f]) => shareOf(f, code) ?? Infinity));
  return Object.keys(state.zones).sort((a, b) => low(a) - low(b) || a.localeCompare(b));
}

function ZoneBars(props: {
  readonly state: StateFile;
  readonly families: [string, DeviceFamily][];
}): ReactElement {
  const zones = zonesByShare(props.state, props.families);
  return (
    <ShowAll
      label="Reporting share by zone"
      items={zones}
      render={(code) => (
        <div className="zone-bars">
          <h3>{props.state.zones[code]?.name ?? code}</h3>
          {props.families.map(([id, f]) => {
            const share = shareOf(f, code);
            return (
              <p key={id} className="zone-share">
                <span className="small">{f.label}</span>
                <Bar share={share} label={`${f.label} reporting in ${code}`} />
                <span className="mono small">
                  {share === null
                    ? "not in the live reading yet"
                    : `${formatPercent(share)} reporting`}
                </span>
              </p>
            );
          })}
        </div>
      )}
    />
  );
}

export function DevicesPage(): ReactElement {
  const { state } = useLive();
  const families = state === null ? [] : Object.entries(state.devices);
  const shown = families.slice(0, MAX_COUNTERS);
  const rest = families.slice(MAX_COUNTERS);
  return (
    <div className="page">
      <PageHead page="devices" />
      <LiveGate what="Each family of devices will appear here with how many are reporting." />
      {state !== null && (
        <>
          <div className="counters">
            {shown.map(([id, f]) => (
              <Counter
                key={id}
                label={f.label}
                value={
                  f.worldwide === null
                    ? "n/a"
                    : `${formatCount(f.worldwide.reported.value)} of ${formatCount(f.worldwide.expected.value)}`
                }
                unit="reporting now, of those expected"
                certainty={f.worldwide?.reported.certainty ?? "not in the live reading yet"}
              />
            ))}
          </div>
          {rest.length > 0 && (
            <details className="fold">
              <summary>More families ({rest.length})</summary>
              <ul className="rows">
                {rest.map(([id, f]) => (
                  <li key={id}>
                    {f.label}:{" "}
                    {f.worldwide === null
                      ? "not in the live reading yet"
                      : `${f.worldwide.reported.value} of ${f.worldwide.expected.value} reporting`}
                  </li>
                ))}
              </ul>
            </details>
          )}
          <FamilyNotes state={state} />
          <Section
            title="Where they are"
            level={2}
            lede="Each dot is an area with devices in it, never one device. A bigger dot has more devices."
          >
            <BeaconMap />
          </Section>
          <Section title="By zone" level={2} lede="Reporting now in each zone, the lowest first.">
            <ZoneBars state={state} families={families} />
          </Section>
        </>
      )}
    </div>
  );
}
