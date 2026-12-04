import { useState, type ReactElement } from "react";
import { zoneName } from "../../copy/zone-name.js";
import { formatCount } from "../../figure/format.js";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { localNumeral } from "../../i18n/translate.js";
import type { ZoneRow } from "../../live/live-state.js";
import { Bar } from "../../ui/Bar.js";
import { LevelChip } from "../../ui/Chip.js";
import { formatPercent } from "../../ui/format.js";
import { ZonePagination } from "./ZonePagination.js";
import "./zone-list.css";

const PAGE_SIZE = 6;

function CountryCard(props: {
  readonly zone: ZoneRow;
  readonly selected: boolean;
  readonly onSelect: () => void;
}): ReactElement {
  const { t, language } = useLanguage();
  const { zone } = props;
  const hasReading = !zone.greyed && zone.level !== "no_reading";
  const signal = hasReading ? (zone.level === "none" ? "normal" : "alert") : "unknown";
  const devices = hasReading ? zone.devices : null;
  const share =
    devices !== null && devices.expected > 0
      ? Math.min(1, Math.max(0, devices.reported / devices.expected))
      : null;
  const percent = share === null ? "" : formatPercent(share);
  const count = (value: number) => localNumeral(language, formatCount(value));

  return (
    <button
      type="button"
      className="zone-card"
      data-zone={zone.code}
      data-signal={signal}
      aria-pressed={props.selected}
      onClick={props.onSelect}
    >
      <span className="zone-card-heading">
        <span className="zone-card-code" aria-hidden="true">
          {zone.code}
        </span>
        <LevelChip level={zone.level} grey={zone.greyed} />
      </span>
      <span className="zone-name">{zone.name}</span>
      {devices !== null && share !== null ? (
        <span className="zone-share">
          <span className="zone-meter-label">
            <span>
              {t("{reporting} of {expected} devices reporting", {
                reporting: count(devices.reported),
                expected: count(devices.expected),
              })}
            </span>
            <strong>{percent}</strong>
          </span>
          <Bar
            share={share}
            label="{share} of devices reporting"
            labelValues={{ share: percent }}
            alert={signal === "alert"}
          />
        </span>
      ) : (
        hasReading && (
          <span className="zone-card-note">
            {zone.darkShare === null
              ? t("No device count")
              : t("{share} dark, estimated", { share: formatPercent(zone.darkShare) })}
          </span>
        )
      )}
    </button>
  );
}

export function ZoneList(props: {
  readonly codes: readonly string[];
  readonly zones: readonly ZoneRow[];
  readonly selected: string | null;
  readonly onSelect: (zone: string) => void;
}): ReactElement {
  const { t, language } = useLanguage();
  const { selected } = props;
  const [navigation, setNavigation] = useState({ page: 1, selected });
  const readings = new Map(props.zones.map((zone) => [zone.code, zone]));
  const rows = props.codes
    .map(
      (code): ZoneRow =>
        readings.get(code) ?? {
          code,
          name: zoneName(code, language),
          level: "no_reading",
          darkShare: null,
          probability: null,
          devices: null,
          greyed: false,
        },
    )
    .sort((a, b) => a.name.localeCompare(b.name, language));
  const total = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const selectedIndex = rows.findIndex(({ code }) => code === selected);
  const page =
    navigation.selected !== selected && selectedIndex >= 0
      ? Math.floor(selectedIndex / PAGE_SIZE) + 1
      : Math.min(navigation.page, total);
  const goTo = (next: number) => setNavigation({ page: next, selected });

  return (
    <div className="zone-list">
      <ul className="zone-cards" aria-label={t("Monitored countries")}>
        {rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((zone) => (
          <li key={zone.code}>
            <CountryCard
              zone={zone}
              selected={selected === zone.code}
              onSelect={() => {
                goTo(page);
                props.onSelect(zone.code);
              }}
            />
          </li>
        ))}
      </ul>
      {total > 1 && <ZonePagination page={page} total={total} onChange={goTo} />}
    </div>
  );
}
