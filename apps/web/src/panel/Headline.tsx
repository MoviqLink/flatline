import type { ReactElement } from "react";
import type { ReplayBundle, ZoneResult } from "@flatline/catalog-types";
import { NOT_DRAWN_NO_SHAPE } from "../copy/copy.js";
import { zoneName } from "../copy/zone-name.js";
import { KindLabel } from "../copy/word-rule.js";
import { Figure, type FigureProps } from "../figure/Figure.js";
import { hatchedText, isHatched, levelWord } from "../rail/order.js";
import { zoneLabel } from "../time/labels.js";
import { HeadlineSentence } from "./HeadlineSentence.js";
import { MagnitudeLine } from "./MagnitudeLine.js";
import { kindWording } from "./view-model.js";

export interface HeadlineProps {
  readonly bundle: ReplayBundle;
  readonly zone: string;
  readonly result: ZoneResult | undefined;
  readonly noShape: boolean;
  readonly mode: FigureProps["mode"];
  readonly warmingUp?: boolean;
  /** Inside the sheet: the probability and the magnitude are in the sentence and in Evidence. */
  readonly compact?: boolean;
}

export const PROVISIONAL_NOTE = "These figures are provisional and may change as late data arrive.";

export function Headline(props: HeadlineProps): ReactElement {
  const { bundle, zone, result, mode } = props;
  const title = (
    <h3 className="zone-name" data-panel="zone-name">
      {zoneName(zone)}
    </h3>
  );
  const shape = props.noShape ? <p data-panel="no-shape">{NOT_DRAWN_NO_SHAPE}</p> : null;
  if (result === undefined || isHatched(result)) {
    return (
      <header data-panel="headline">
        {title}
        <p data-panel="hatched">{hatchedText(result?.note, props.warmingUp === true)}</p>
        {shape}
      </header>
    );
  }
  const kind = kindWording(result);
  const tz = bundle.zoneTimeZones[zone] ?? bundle.timeZone;
  const since = result.episode.open ? result.episode.openedAt : null;
  return (
    <header data-panel="headline" data-level={result.level}>
      {title}
      <p data-panel="level">
        <span className="level-word">{levelWord(result.level)}</span>
        {result.episode.recovering ? <span data-panel="recovering"> Recovering</span> : null}
        {kind !== null && (
          <span className="kind-word">
            {" "}
            <KindLabel text={kind.text} />
          </span>
        )}
      </p>
      {props.compact === true ? null : (
        <p className="headline-figure" data-panel="probability">
          <Figure {...result.pOutage} provisional={result.provisional} mode={mode} />
        </p>
      )}
      <HeadlineSentence result={result} mode={mode} />
      {since !== null && <p data-panel="open-since">Open since {zoneLabel(since, tz)}</p>}
      {props.compact === true ? null : <MagnitudeLine result={result} mode={mode} />}
      {result.provisional && <p data-panel="provisional">{PROVISIONAL_NOTE}</p>}
      {shape}
    </header>
  );
}
