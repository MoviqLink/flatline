import type { ReactElement } from "react";
import type { StateFile } from "@flatline/catalog-types";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { Section } from "../../ui/Section.js";
import { ageText } from "../../live/live-words.js";

export type SourceWord = "answered" | "late" | "missing";

/** Missing: it did not answer or never observed. Late: its last observation is over two bins old. */
export function sourceWord(
  s: StateFile["sources"][string],
  windowEnd: number,
  binSeconds: number,
): SourceWord {
  if (!s.answered || s.lastObservationAt === null) return "missing";
  return windowEnd - s.lastObservationAt > 2 * binSeconds ? "late" : "answered";
}

/** One chip per source: a word and its age. Credit lines live in Sources, not here. */
export function SourcesNow(props: {
  readonly state: StateFile;
  readonly now: number;
}): ReactElement {
  const { t, language } = useLanguage();
  const { state, now } = props;
  const entries = Object.entries(state.sources);
  return (
    <Section
      title="Sources right now"
      level={2}
      lede="Which public sources answered in the last reading."
    >
      <ul className="chip-row">
        {entries.map(([id, s]) => {
          const word = sourceWord(s, state.reading.window.end, state.reading.window.binSeconds);
          return (
            <li key={id}>
              <span className="chip" data-source-state={word}>
                {id} · {t(word)}
                {s.lastObservationAt === null
                  ? ""
                  : ` · ${ageText(now - s.lastObservationAt, language)}`}
              </span>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}
