import { localNumeral, translator, type Language } from "../../i18n/translate.js";
import { formatCount } from "../../figure/format.js";

export interface Tally {
  readonly listed: number;
  readonly reporting: number;
}
const COUNTED_UNIT = "listed · {reporting} reporting now · {silent} silent";

export function tallyProps(tally: Tally, language: Language) {
  const count = (value: number): string => localNumeral(language, formatCount(value));
  return {
    value: formatCount(tally.listed),
    unit: COUNTED_UNIT,
    unitValues: {
      reporting: count(tally.reporting),
      silent: count(Math.max(0, tally.listed - tally.reporting)),
    },
  };
}

/** The devices listed, as the figure, and under it how many report and how many are silent. */
export const counted = (tally: Tally): { value: string; unit: string } => {
  const props = tallyProps(tally, "en");
  return { value: props.value, unit: translator("en")(props.unit, props.unitValues) };
};
