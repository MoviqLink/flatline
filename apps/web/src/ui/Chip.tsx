import type { ReactElement } from "react";
import { useLanguage } from "../i18n/LanguageContext.js";
import type { StateLevel } from "@flatline/catalog-types";

export const LEVEL_WORDS: Readonly<Record<StateLevel, string>> = {
  none: "Normal",
  watch: "Watch",
  confirmed: "Confirmed",
  no_reading: "No reading",
};

/** The level as an outlined chip: the word carries the state, the outline backs it. */
export function LevelChip(props: {
  readonly level: StateLevel;
  readonly grey?: boolean;
}): ReactElement {
  const { t } = useLanguage();
  const level = t(LEVEL_WORDS[props.level]);
  return (
    <span className="chip" data-level={props.level} data-grey={props.grey === true}>
      {props.grey === true ? t("{level} (stale)", { level }) : level}
    </span>
  );
}

export function Chip(props: { readonly text: string }): ReactElement {
  const { t } = useLanguage();
  return <span className="chip">{t(props.text)}</span>;
}
