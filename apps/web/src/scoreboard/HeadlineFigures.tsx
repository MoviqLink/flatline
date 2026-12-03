import type { ReactElement } from "react";
import type { ScoreboardFact, ScoreboardFile, ScoreboardGroup } from "@flatline/catalog-types";
import type { FigureMode } from "../shell/figure-mode.js";
import { Cell, FactFigure, isFactLike } from "./Cell.js";
import {
  ABSENT,
  ALARMS_LABEL,
  CONTROL_HOURS_LABEL,
  CONTROL_HOURS_MISSING,
  GATE_LABEL,
  HASH_LABEL,
  UPPER_LIMIT_LABEL,
  VERDICT_TITLE,
  ZONE_HOURS_LABEL,
  humanize,
} from "./words.js";

const isGroup = (x: unknown): x is ScoreboardGroup =>
  typeof x === "object" && x !== null && "rate" in x && "isUpperBound" in x;

const isRate = (key: string, value: unknown): boolean =>
  /falseAlarm/i.test(key) || (isFactLike(value) && value.isUpperBound === true);

/** The control zone-hours the file records: a headline Fact, else the controls entry. */
function controlHours(file: ScoreboardFile): unknown {
  const key = Object.keys(file.headline).find((k) => /^controlZoneHours$/i.test(k));
  if (key !== undefined) return file.headline[key];
  return file.controls["zoneHours"];
}

function Group(props: { readonly g: ScoreboardGroup; readonly mode: FigureMode }): ReactElement {
  const { g, mode } = props;
  const rate = {
    ...(g.rate as ScoreboardFact),
    isUpperBound: g.isUpperBound,
    boundedNotVerified: g.boundedNotVerified,
  };
  return (
    <span className="scoreboard-group">
      <FactFigure fact={rate} mode={mode} /> {UPPER_LIMIT_LABEL}:{" "}
      <Cell value={g.upperLimit95} mode={mode} /> {ALARMS_LABEL}:{" "}
      <Cell value={g.alarms} mode={mode} /> {ZONE_HOURS_LABEL}:{" "}
      <Cell value={g.zoneHours} mode={mode} />
    </span>
  );
}

function Verdict(props: { readonly file: ScoreboardFile }): ReactElement | null {
  const v = props.file.verdict;
  if (v === undefined) return null;
  const statement = v["statement"];
  return (
    <section className="scoreboard-verdict" aria-label={VERDICT_TITLE}>
      <h2>{VERDICT_TITLE}</h2>
      <p>{typeof statement === "string" ? statement : ABSENT}</p>
    </section>
  );
}

/** The headline, in the order of the file, then the verdict as written. Nothing here is typed by hand. */
export function HeadlineFigures(props: {
  readonly file: ScoreboardFile;
  readonly mode: FigureMode;
}): ReactElement {
  const { file, mode } = props;
  const entries = Object.entries(file.headline).filter(
    ([, v]) => typeof v !== "object" || isFactLike(v) || isGroup(v),
  );
  return (
    <>
      <dl className="scoreboard-headline">
        {entries.map(([key, value]) => {
          const label =
            key === "gateStatus" ? GATE_LABEL : key === "settingsHash" ? HASH_LABEL : humanize(key);
          return (
            <div className="scoreboard-headline-item" key={key} data-field={key}>
              <dt>{label}</dt>
              <dd>
                {isGroup(value) ? (
                  <Group g={value} mode={mode} />
                ) : (
                  <Cell value={value} mode={mode} />
                )}
                {!isGroup(value) && isRate(key, value) ? (
                  <>
                    {" "}
                    {CONTROL_HOURS_LABEL}:{" "}
                    {controlHours(file) === undefined ? (
                      CONTROL_HOURS_MISSING
                    ) : (
                      <Cell value={controlHours(file)} mode={mode} />
                    )}
                  </>
                ) : null}
              </dd>
            </div>
          );
        })}
      </dl>
      <Verdict file={file} />
    </>
  );
}
