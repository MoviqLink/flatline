import type { ReactElement } from "react";
import type { ScoreboardFile } from "@flatline/catalog-types";
import type { FigureMode } from "../shell/figure-mode.js";
import { Cell, FactFigure, isFactLike } from "./Cell.js";
import {
  CONTROL_HOURS_LABEL,
  CONTROL_HOURS_MISSING,
  GATE_LABEL,
  HASH_LABEL,
  humanize,
} from "./words.js";

const isRate = (key: string, value: unknown): boolean =>
  /falseAlarm/i.test(key) || (isFactLike(value) && value.isUpperBound === true);

/** The control zone-hours the file records: a headline Fact, else the controls entry. */
function controlHours(file: ScoreboardFile): unknown {
  const key = Object.keys(file.headline).find((k) => /zoneHours/i.test(k));
  if (key !== undefined) return file.headline[key];
  return file.controls["zoneHours"];
}

function ControlHours(props: {
  readonly file: ScoreboardFile;
  readonly mode: FigureMode;
}): ReactElement {
  const hours = controlHours(props.file);
  return (
    <span className="scoreboard-control-hours">
      {CONTROL_HOURS_LABEL}:{" "}
      {hours === undefined ? CONTROL_HOURS_MISSING : <Cell value={hours} mode={props.mode} />}
    </span>
  );
}

/** The headline object, in the order of the file. Nothing here is typed by hand. */
export function HeadlineFigures(props: {
  readonly file: ScoreboardFile;
  readonly mode: FigureMode;
}): ReactElement {
  const { file, mode } = props;
  const entries = Object.entries(file.headline);
  return (
    <dl className="scoreboard-headline">
      {entries.map(([key, value]) => {
        const label =
          key === "gateStatus" ? GATE_LABEL : key === "settingsHash" ? HASH_LABEL : humanize(key);
        return (
          <div className="scoreboard-headline-item" key={key} data-field={key}>
            <dt>{label}</dt>
            <dd>
              {isFactLike(value) ? (
                <FactFigure fact={value} mode={mode} />
              ) : (
                <Cell value={value} mode={mode} />
              )}
              {isRate(key, value) ? (
                <>
                  {" "}
                  <ControlHours file={file} mode={mode} />
                </>
              ) : null}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
