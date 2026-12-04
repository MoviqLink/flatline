import type { ReactElement } from "react";
import { useLanguage } from "../i18n/LanguageContext.js";
import type { FigureMode } from "../shell/figure-mode.js";
import { Cell } from "./Cell.js";
import { scoreField } from "../pages/accuracy/technical-copy.js";
import { NO_ROWS } from "./words.js";

const isRecord = (x: unknown): x is Record<string, unknown> =>
  typeof x === "object" && x !== null && !Array.isArray(x);

/** Columns in order of first appearance across the rows. */
function columnsOf(rows: readonly Record<string, unknown>[]): string[] {
  const seen: string[] = [];
  for (const row of rows)
    for (const key of Object.keys(row)) if (!seen.includes(key)) seen.push(key);
  return seen;
}

/** One table of the file: detection rows or ablation rows. Cells keep their own certainty. */
export function ScoreboardTable(props: {
  readonly title: string;
  readonly rows: readonly unknown[];
  readonly mode: FigureMode;
}): ReactElement {
  const { language, t } = useLanguage();
  const records = props.rows.filter(isRecord);
  const columns = columnsOf(records);
  return (
    <section className="scoreboard-table" aria-label={t(props.title)}>
      <h2>{t(props.title)}</h2>
      {records.length === 0 ? (
        <p>{t(NO_ROWS)}</p>
      ) : (
        <table>
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c} scope="col">
                  {scoreField(c, language)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {records.map((row, i) => (
              <tr key={i}>
                {columns.map((c) => (
                  <td key={c}>
                    <Cell value={row[c]} mode={props.mode} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

/** Control accounting: the `controls` object of the file as name and value pairs. */
export function ControlAccounting(props: {
  readonly title: string;
  readonly controls: Readonly<Record<string, unknown>>;
  readonly mode: FigureMode;
}): ReactElement {
  const { language, t } = useLanguage();
  const entries = Object.entries(props.controls);
  return (
    <section className="scoreboard-table" aria-label={t(props.title)}>
      <h2>{t(props.title)}</h2>
      {entries.length === 0 ? (
        <p>{t(NO_ROWS)}</p>
      ) : (
        <dl>
          {entries.map(([key, value]) => (
            <div key={key}>
              <dt>{scoreField(key, language)}</dt>
              <dd>
                <Cell value={value} mode={props.mode} />
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
