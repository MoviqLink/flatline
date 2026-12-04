import { territory } from "./territory.es.js";
import { distributor } from "./distributor.es.js";
import { scoreFields } from "./score-fields.es.js";
import { country } from "./country.es.js";
import { detail } from "./detail.es.js";
import { accuracy } from "./accuracy.es.js";
import { devices } from "./devices.es.js";
import { gridDetails } from "./grid-details.es.js";
import { replay } from "./replay.es.js";
import { overview } from "./overview.es.js";
import { home } from "./home.es.js";
import { observatory } from "./observatory.es.js";
import { grid } from "./grid.es.js";
import { menu } from "./menu.es.js";
import { figures } from "./figures.es.js";
import { radio } from "./radio.es.js";
import { history } from "./history.es.js";
import { routes } from "./routes.es.js";
import { shell } from "./shell.es.js";
import { siteInformation } from "./site-information.es.js";
import { common } from "./common.es.js";
import { live } from "./live.es.js";

export type Language = "en" | "es";
export type Values = Readonly<Record<string, string | number>>;
export type Translate = (english: string, values?: Values) => string;

const spanish = new Map(
  Object.entries({
    ...routes,
    ...history,
    ...radio,
    ...figures,
    ...menu,
    ...grid,
    ...overview,
    ...replay,
    ...gridDetails,
    ...devices,
    ...territory,
    ...accuracy,
    ...detail,
    ...scoreFields,
    ...distributor,
    ...shell,
    ...common,
    ...siteInformation,
    ...live,
    ...country,
    ...home,
    ...observatory,
  }),
);
const missing = new Set<string>();
const spanishNumber = new Intl.NumberFormat("es-ES", {
  useGrouping: true,
  maximumSignificantDigits: 16,
});

/** List the missing Spanish strings encountered along the exercised routes. */
export function missingTranslations(): readonly string[] {
  return [...missing].sort();
}

export function localNumber(language: Language, value: number): string {
  return language === "es"
    ? spanishNumber.format(value).replace(/^(-?)(\d)(\d{3})(?=,|$)/, "$1$2.$3")
    : String(value);
}

/** Localize a formatted numeral while preserving its original precision. */
export function localNumeral(language: Language, english: string): string {
  if (language === "en") return english;
  const parsed = /^(-?[\d,]+)(?:\.(\d+))?$/.exec(english);
  if (parsed === null) return english;
  const whole = (parsed[1] ?? "").replaceAll(",", "").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return parsed[2] === undefined ? whole : `${whole},${parsed[2]}`;
}

const translators: Record<Language, Translate> = {
  en: (english, values) => interpolate("en", english, values),
  es: (english, values) => {
    if (english.trim() === "") return english;
    const translated = spanish.get(english);
    if (translated === undefined) missing.add(english);
    return interpolate("es", translated ?? english, values);
  },
};

function interpolate(language: Language, message: string, values?: Values): string {
  if (values === undefined) return message;
  return message.replace(/\{(\w+)\}/g, (placeholder: string, key: string) => {
    const value = values[key];
    return typeof value === "number" ? localNumber(language, value) : (value ?? placeholder);
  });
}

export function translator(language: Language): Translate {
  return translators[language];
}
