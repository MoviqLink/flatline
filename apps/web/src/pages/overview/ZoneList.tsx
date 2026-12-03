import type { ReactElement } from "react";
import { Bar } from "../../ui/Bar.js";
import { LevelChip } from "../../ui/Chip.js";
import { ShowAll } from "../../ui/ShowAll.js";
import { formatPercent } from "../../ui/format.js";
import type { ZoneRow } from "../../live/live-state.js";

/** Zones above normal first. Each row: name, level chip, dark share as a thin bar with its figure. */
export function ZoneList(props: {
  readonly zones: readonly ZoneRow[];
  readonly selected: string | null;
  readonly onSelect: (zone: string) => void;
}): ReactElement {
  return (
    <nav className="zone-list" aria-label="Zones by level">
      <ShowAll
        label="Zones"
        items={props.zones}
        render={(z) => (
          <button
            type="button"
            className="map-zone-row"
            data-zone={z.code}
            aria-pressed={props.selected === z.code}
            onClick={() => props.onSelect(z.code)}
          >
            <span className="zone-name">{z.name}</span>
            <LevelChip level={z.level} grey={z.greyed} />
            {z.level === "no_reading" ? (
              <span className="small">no reading</span>
            ) : (
              <span className="zone-share">
                <Bar
                  share={z.darkShare}
                  label="Dark share"
                  alert={z.level === "confirmed" && !z.greyed}
                />
                <span className="mono small">
                  {z.darkShare === null ? "n/a" : formatPercent(z.darkShare)} dark
                </span>
              </span>
            )}
          </button>
        )}
      />
    </nav>
  );
}
