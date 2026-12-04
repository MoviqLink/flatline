import type { ReactElement } from "react";
import { useLanguage } from "../i18n/LanguageContext.js";

/** A keyboard-operable switch: a native button with role="switch". Enter and Space toggle it. */
export function HindsightSwitch(props: {
  readonly on: boolean;
  readonly onChange: (on: boolean) => void;
}): ReactElement {
  const { t } = useLanguage();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={props.on}
      className="chip hindsight-switch"
      onClick={() => props.onChange(!props.on)}
    >
      {t(props.on ? "Later estimate: on" : "Later estimate: off")}
    </button>
  );
}
