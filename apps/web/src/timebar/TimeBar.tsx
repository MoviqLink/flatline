import {
  useCallback,
  useMemo,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type ReactElement,
} from "react";
import { useLanguage } from "../i18n/LanguageContext.js";
import { useBundle } from "../data/BundleContext.js";
import { PLAY_RATE_MS } from "../settings.js";
import { buildRailSnapshot, orderRail } from "../rail/order.js";
import { zoneLabel } from "../time/labels.js";
import { OnsetList, OnsetTicks, onsetMarks } from "./OnsetMarks.js";
import { binToPosition, positionToBin, stepBin, type StepKey } from "./scrubber.js";
import { usePlayback } from "./usePlayback.js";
import "./timebar.css";

const KEYS: Readonly<Record<string, StepKey>> = {
  ArrowLeft: "left",
  ArrowRight: "right",
  Home: "home",
  End: "end",
};

const RANK: Readonly<Record<string, number>> = { none: 0, watch: 1, confirmed: 2 };

/** The highest level over the zones at one bin. A bin with no result is "none". */
function binLevel(bundle: ReturnType<typeof useBundle>["bundle"], bin: number): string {
  let best = "none";
  for (const z of bundle.zones) {
    const r = bundle.results[z]?.[String(bin)];
    if (r !== undefined && r.witnesses.used.length > 0 && (RANK[r.level] ?? 0) > (RANK[best] ?? 0))
      best = r.level;
  }
  return best;
}

export function TimeBar(): ReactElement {
  const { t } = useLanguage();
  const { bundle, selectedBin, selectedZone, setSelectedBin } = useBundle();
  const { bins } = bundle;
  const index = Math.max(0, bins.indexOf(selectedBin));
  const goTo = useCallback(
    (i: number) => setSelectedBin(bins[i] as number),
    [bins, setSelectedBin],
  );
  const [speed, setSpeed] = useState(1);
  const { playing, toggle } = usePlayback(index, bins.length, goTo, speed);

  const zone = useMemo(
    () =>
      selectedZone ?? orderRail(buildRailSnapshot(bundle, selectedBin))[0]?.zone ?? bundle.zones[0],
    [selectedZone, bundle, selectedBin],
  );
  const iana = (zone === undefined ? undefined : bundle.zoneTimeZones[zone]) ?? bundle.timeZone;
  const label = zoneLabel(selectedBin, iana);
  const marks = onsetMarks(bundle);
  const provisional = bundle.zones.some(
    (z) => bundle.results[z]?.[String(selectedBin)]?.provisional === true,
  );

  // While it plays, the thumb crosses one step in the time the step lasts, at a constant speed.
  const thumb = {
    left: `${binToPosition(index, bins, 100)}%`,
    ...(playing ? { "--thumb-ms": `${PLAY_RATE_MS / speed}ms`, "--thumb-ease": "linear" } : {}),
  } as CSSProperties;

  const onKey = (e: KeyboardEvent<HTMLDivElement>): void => {
    const key = KEYS[e.key];
    if (key === undefined) return;
    e.preventDefault();
    goTo(stepBin(index, bins.length, key));
  };
  const onClick = (e: MouseEvent<HTMLDivElement>): void => {
    const r = e.currentTarget.getBoundingClientRect();
    if (r.width > 0) goTo(positionToBin(e.clientX - r.left, bins, r.width));
  };

  return (
    <section className="timebar" aria-label={t("Time bar")}>
      <button type="button" className="button timebar-play" aria-pressed={playing} onClick={toggle}>
        {t(playing ? "Pause" : "Play")}
      </button>
      <label className="small">
        {t("Speed")}{" "}
        <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
          {[1, 2, 4].map((n) => (
            <option key={n} value={n}>{`${n}x`}</option>
          ))}
        </select>
      </label>
      <div
        className="timebar-track"
        role="slider"
        tabIndex={0}
        aria-label={t("Replay time")}
        aria-valuemin={0}
        aria-valuemax={Math.max(bins.length - 1, 0)}
        aria-valuenow={index}
        aria-valuetext={label}
        onKeyDown={onKey}
        onClick={onClick}
      >
        <span className="timebar-bins" aria-hidden="true">
          {bins.map((b) => (
            <span key={b} data-level={binLevel(bundle, b)} />
          ))}
        </span>
        <span className="timebar-thumb" style={thumb} />
        <OnsetTicks bundle={bundle} marks={marks} />
      </div>
      <p className="timebar-now">
        <span className="mono">{label}</span>
        {provisional ? <span className="timebar-provisional"> {t("Provisional")}</span> : null}
      </p>
      <OnsetList marks={marks} ianaZone={iana} />
    </section>
  );
}
