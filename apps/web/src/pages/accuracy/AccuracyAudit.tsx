import type { ReactElement } from "react";
import type { ScoreboardFile } from "@flatline/catalog-types";
import { Words } from "../../copy/word-rule.js";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { HeadlineFigures } from "../../scoreboard/HeadlineFigures.js";
import { MethodSection, type MethodText } from "../../scoreboard/method.js";
import { ControlAccounting, ScoreboardTable } from "../../scoreboard/ScoreboardTable.js";
import { flatten } from "../../scoreboard/flatten.js";
import type { FigureMode } from "../../shell/figure-mode.js";
import { Notice } from "../../ui/Notice.js";
import { AblationBars } from "./AblationBars.js";
import { falseAlarmSentence } from "./events-words.js";
import { verdictWords } from "./verdict.js";

export function AccuracyAudit(props: {
  readonly file: ScoreboardFile;
  readonly mode: FigureMode;
  readonly method: MethodText | null;
  readonly hasEventRows: boolean;
}): ReactElement {
  const { t, language } = useLanguage();
  const { file, mode } = props;
  const statement = verdictWords(file.verdict, language);
  const sentence = falseAlarmSentence(file, language);
  const unmet = file.verdict?.["verdict"] === "does not meet";

  return (
    <details className="fold accuracy-audit">
      <summary>{t("Method, control tests and limits")}</summary>
      <p className="small">
        {t("Computed by npm run validate. Settings hash and every figure are in the list below.")}
      </p>
      {sentence !== null && (
        <p data-accuracy="false-alarms">
          <Words text={sentence} literal />
        </p>
      )}
      {typeof statement === "string" && (
        <Notice tone={unmet ? "alert" : undefined}>
          <Words text={statement} literal />
        </Notice>
      )}
      <AblationBars rows={file.detection.ablation} />
      <HeadlineFigures file={file} mode={mode} />
      {!props.hasEventRows && (
        <ScoreboardTable title="Detection" rows={file.detection.rows} mode={mode} />
      )}
      <ScoreboardTable
        title="Ablation"
        rows={file.detection.ablation.map((r) =>
          typeof r === "object" && r !== null ? flatten(r as Record<string, unknown>) : r,
        )}
        mode={mode}
      />
      <ControlAccounting title="Control accounting" controls={flatten(file.controls)} mode={mode} />
      <MethodSection method={props.method} title="Method" />
    </details>
  );
}
