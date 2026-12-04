import type { ReactElement } from "react";
import type { DeviceFamily, StateFile } from "@flatline/catalog-types";
import {
  FAMILY_LIVE,
  FAMILY_NOTES,
  FAMILY_REPLAY_HREF,
  FAMILY_REPLAY_LINK,
  familyName,
} from "../../copy/families.js";
import { useLanguage } from "../../i18n/LanguageContext.js";
import type { LiveFreshness } from "../../live/live-state.js";
import { Words } from "../../copy/word-rule.js";
import { Link } from "../../router/Router.js";
import { Section } from "../../ui/Section.js";
import "./family-notes.css";

function networkStatus(
  state: StateFile,
  family: DeviceFamily | undefined,
  source: string | undefined,
): "live" | "silent" | null {
  if (source !== undefined && state.sources[source]?.answered === false) return null;
  const reports = family?.worldwide
    ? [family.worldwide.reported]
    : Object.values(family?.byZone ?? {}).map(({ reported }) => reported);
  const usable = reports.filter(
    ({ sourceId }) =>
      sourceId.length === 0 || sourceId.some((id) => state.sources[id]?.answered !== false),
  );
  if (usable.length === 0) return null;
  return usable.some(({ value }) => value > 0) ? "live" : "silent";
}

export function FamilyNotes({
  state,
  freshness,
}: {
  readonly state: StateFile | null;
  readonly freshness: LiveFreshness;
}): ReactElement | null {
  const { t } = useLanguage();
  if (state === null || freshness !== "fresh") return null;
  const configured = new Map(FAMILY_NOTES.map((family) => [family.id, family]));
  const { devices } = state;
  const ids = [
    ...new Set([
      ...configured.keys(),
      ...Object.keys(devices).filter((id) => id !== "sensor-community"),
    ]),
  ];
  const networks = ids.flatMap((id) => {
    const config = configured.get(id);
    const data =
      devices[id] ?? (id === "citizen-sensors" ? devices["sensor-community"] : undefined);
    const status = networkStatus(state, data, config?.source);
    return status === null ? [] : [{ id, config, label: data?.label ?? id, status }];
  });
  if (networks.length === 0) return null;
  const showArchive = FAMILY_NOTES.some(
    ({ id, replay }) => replay && !networks.some((network) => network.id === id),
  );
  return (
    <Section
      title="Main device networks"
      level={2}
      lede="What Flatline can listen to, and what the live reading has today."
    >
      <ul className="rows family-notes">
        {networks.map(({ id, config, label, status }) => (
          <li key={id} data-family={id} data-live={status === "live"}>
            <span className="zone-name">
              {config ? t(config.shortName ?? familyName(id)) : label}
            </span>
            <span className="chip family-network-status" data-status={status}>
              {t(status === "live" ? FAMILY_LIVE : "No recent signals")}
            </span>
            <span className="small">{config && t(config.what)}</span>
          </li>
        ))}
      </ul>
      {showArchive && (
        <p className="small">
          <Link href={FAMILY_REPLAY_HREF}>
            <Words text={FAMILY_REPLAY_LINK} />
          </Link>
        </p>
      )}
    </Section>
  );
}
