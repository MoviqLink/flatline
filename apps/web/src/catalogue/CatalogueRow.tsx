import type { ReactElement } from "react";
import type { CatalogEntry } from "@flatline/catalog-types";
import { SIMULATION_LABEL } from "../copy/copy.js";
import { Link } from "../router/Router.js";
import { isoToEpoch, zoneLabel } from "../time/labels.js";

const VERDICT_WORDS: Readonly<Record<CatalogEntry["verdict"], string>> = {
  match: "Matches the verified account",
  differs: "Differs from the verified account",
  "no-precise-source": "No precise source for the verified account",
};

/** Onset in UTC, with the local time of the first affected zone beside it. */
export function onsetText(entry: CatalogEntry): string {
  const iso = entry.verifiedOnsetUtc ?? entry.assumedOnsetUtc;
  const epoch = isoToEpoch(iso);
  if (epoch === null) return "Onset not readable";
  const first = entry.zones[0];
  const tz = first === undefined ? undefined : entry.zoneTimeZones[first];
  const date = new Date(epoch * 1000).toISOString().slice(0, 10);
  return `${date} ${zoneLabel(epoch, tz ?? "UTC")}`;
}

export function CatalogueRow(props: { readonly entry: CatalogEntry }): ReactElement {
  const { entry } = props;
  const label = entry.verifiedOnsetUtc === null ? "Assumed onset" : "Verified onset";
  return (
    <li className="catalogue-row">
      <Link href={`/replay/${encodeURIComponent(entry.id)}`}>
        <span className="row-name">{entry.name}</span>
        {entry.kind === "simulation" ? (
          <span className="row-simulation"> {SIMULATION_LABEL}</span>
        ) : null}
        <span className="row-zones"> {entry.zones.join(", ")}</span>
        <span className="row-onset">
          {" "}
          {label}: {onsetText(entry)}
        </span>
        <span className="row-verdict"> {VERDICT_WORDS[entry.verdict]}</span>
        <span className="row-certainty"> reference</span>
      </Link>
    </li>
  );
}
