import type { ReactElement } from "react";
import type { ScoreboardFact, ScoreboardFile, ScoreboardGroup } from "@flatline/catalog-types";
import { useLanguage } from "../i18n/LanguageContext.js";
import { Words } from "../copy/word-rule.js";
import { verdictWords } from "../pages/accuracy/verdict.js";
import type { FigureMode } from "../shell/figure-mode.js";
import { scoreField } from "../pages/accuracy/technical-copy.js";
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
  const { t } = useLanguage();
  const { g, mode } = props;
  const rate = {
    ...(g.rate as ScoreboardFact),
    isUpperBound: g.isUpperBound,
    boundedNotVerified: g.boundedNotVerified,
  };
  return (
    <span className="scoreboard-group">
      <FactFigure fact={rate} mode={mode} /> {t(UPPER_LIMIT_LABEL)}:{" "}
      <Cell value={g.upperLimit95} mode={mode} /> {t(ALARMS_LABEL)}:{" "}
      <Cell value={g.alarms} mode={mode} /> {t(ZONE_HOURS_LABEL)}:{" "}
      <Cell value={g.zoneHours} mode={mode} />
    </span>
  );
}

function Verdict(props: { readonly file: ScoreboardFile }): ReactElement | null {
  const { t, language } = useLanguage();
  const v = props.file.verdict;
  if (v === undefined) return null;
  const statement = verdictWords(v, language);
  return (
    <section className="scoreboard-verdict" aria-label={t(VERDICT_TITLE)}>
      <h2>{t(VERDICT_TITLE)}</h2>
      <p>
        <Words text={statement ?? t(ABSENT)} literal />
      </p>
    </section>
  );
}

/** The headline, in the order of the file, then the verdict as written. Nothing here is typed by hand. */
export function HeadlineFigures(props: {
  readonly file: ScoreboardFile;
  readonly mode: FigureMode;
}): ReactElement {
  const { language, t } = useLanguage();
  const { file, mode } = props;
  const entries = Object.entries(file.headline).filter(
    ([, v]) => typeof v !== "object" || isFactLike(v) || isGroup(v),
  );
  return (
    <>
      <dl className="scoreboard-headline">
        {entries.map(([key, value]) => {
          const label =
            key === "gateStatus"
              ? t(GATE_LABEL)
              : key === "settingsHash"
                ? t(HASH_LABEL)
                : scoreField(key, language);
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
                    {t(CONTROL_HOURS_LABEL)}:{" "}
                    {controlHours(file) === undefined ? (
                      t(CONTROL_HOURS_MISSING)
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
