import type { ReactElement } from "react";
import type { ReplayBundle } from "@flatline/catalog-types";
import { useLanguage } from "../i18n/LanguageContext.js";
import { isoToEpoch, zoneLabel } from "../time/labels.js";
import { binToPosition } from "./scrubber.js";

export interface OnsetMark {
  readonly name: "Verified onset" | "Assumed onset";
  readonly epoch: number;
}

/** Match: the verified onset. Differs: both. No verified onset: the assumed one. */
export function onsetMarks(bundle: ReplayBundle): OnsetMark[] {
  const a = bundle.verifiedAccount;
  const verified = a.verifiedOnsetUtc === null ? null : isoToEpoch(a.verifiedOnsetUtc);
  const assumed = isoToEpoch(a.assumedOnsetUtc);
  const marks: OnsetMark[] = [];
  if (verified !== null) marks.push({ name: "Verified onset", epoch: verified });
  if ((verified === null || a.verdict === "differs") && assumed !== null) {
    marks.push({ name: "Assumed onset", epoch: assumed });
  }
  return marks;
}

/** Index of the Bin that holds `epoch`: the last Bin that starts at or before it. */
function binIndexOf(bins: readonly number[], epoch: number): number {
  let at = 0;
  bins.forEach((b, i) => {
    if (b <= epoch) at = i;
  });
  return at;
}

/** Track marks, placed by binToPosition so they line up with the scrubber. */
export function OnsetTicks(props: {
  readonly bundle: ReplayBundle;
  readonly marks: readonly OnsetMark[];
}): ReactElement {
  const { bundle, marks } = props;
  return (
    <>
      {marks.map((m) => (
        <span
          key={m.name}
          className="timebar-mark"
          data-mark={m.name}
          style={{ left: `${binToPosition(binIndexOf(bundle.bins, m.epoch), bundle.bins, 100)}%` }}
        />
      ))}
    </>
  );
}

export function OnsetList(props: {
  readonly marks: readonly OnsetMark[];
  readonly ianaZone: string;
}): ReactElement {
  const { t } = useLanguage();
  return (
    <ul className="timebar-onsets">
      {props.marks.map((m) => (
        <li key={m.name}>
          {t(m.name)}: <span className="mono">{zoneLabel(m.epoch, props.ianaZone)}</span>
        </li>
      ))}
    </ul>
  );
}
