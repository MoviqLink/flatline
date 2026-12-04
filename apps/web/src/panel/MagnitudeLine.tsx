import type { ReactElement } from "react";
import type { ZoneResult } from "@flatline/catalog-types";
import { useLanguage } from "../i18n/LanguageContext.js";
import { Figure, type FigureProps } from "../figure/Figure.js";
import { magnitudeWording } from "./view-model.js";

/** Magnitude as the engine gives it. Missing: the fixed words plus the engine's reason. */
export function MagnitudeLine(props: {
  readonly result: ZoneResult;
  readonly mode: FigureProps["mode"];
}): ReactElement {
  const { t, language } = useLanguage();
  const { result } = props;
  const missing = magnitudeWording(result, language);
  if (missing !== null || result.magnitude === null) {
    return <p data-panel="magnitude">{missing}</p>;
  }
  return (
    <p data-panel="magnitude">
      {t("Magnitude:")}{" "}
      <Figure {...result.magnitude} provisional={result.provisional} mode={props.mode} />{" "}
      {t(result.magnitudeCalibration ?? "uncalibrated")}
    </p>
  );
}
