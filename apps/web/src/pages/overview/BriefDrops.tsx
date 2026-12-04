import type { ReactElement } from "react";
import type { StateFile, ZoneDrops } from "@flatline/catalog-types";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { localNumeral } from "../../i18n/translate.js";
import { formatCount } from "../../figure/format.js";
import { FactOrigin } from "../../ui/FactText.js";
import { ShareRing } from "../../ui/ShareRing.js";
import { MiniBars } from "../../ui/MiniBars.js";
import { utcClock, utcStamp } from "../../ui/time.js";
import "./brief-drops.css";

export const DROPS_MEANS =
  "A connection drop means a probe stopped reporting. A power cut, an internet problem or a device restart can all cause it.";
export const NO_DROPS = "No connection history is available for this country in this reading.";

/** "99.2 %": one decimal, and never 100 % while a probe was silent at some time. */
export const connectedText = (share: number): string =>
  `${(share < 1 ? Math.min(share * 100, 99.9) : 100).toFixed(1)} %`;

/** What Flatline's own probes saw in the zone over the window: the time they reported and their drops. */
export function BriefDrops(props: {
  readonly drops: ZoneDrops | undefined;
  readonly window: StateFile["reading"]["window"];
}): ReactElement {
  const { t, language } = useLanguage();
  const number = (n: number): string => localNumeral(language, formatCount(n));
  const d = props.drops;
  if (d === undefined) return <dd data-drops="none">{t(NO_DROPS)}</dd>;
  const { start, end } = props.window;
  const bars = d.perHour.map((value, i) => {
    const from = start + i * 3600;
    const until = Math.min(from + 3600, end);
    return {
      value,
      label: utcClock(from).slice(0, 5),
      detail: t("{from} – {to} · {count} lost connections", {
        from: utcStamp(from),
        to: utcStamp(until),
        count: number(value),
      }),
    };
  });
  return (
    <dd data-drops="counted">
      <span className="ring-reading">
        <ShareRing
          share={d.connected.value}
          value={`${localNumeral(language, connectedText(d.connected.value).slice(0, -2))} %`}
        />{" "}
        <span>
          {t("of the time the probes of this zone were reporting.")}{" "}
          <FactOrigin fact={d.connected} visibleTime />
        </span>
      </span>
      <span className="brief-line">
        {t(d.drops.value === 1 ? "{count} connection drop" : "{count} connection drops", {
          count: number(d.drops.value),
        })}
        · {t("{count} back within thirty minutes.", { count: number(d.short.value) })}
        {d.peak !== null &&
          t(" Most at once: {count} at {time}.", {
            count: number(d.peak.count),
            time: utcClock(Number(d.peak.bin)),
          })}
      </span>
      {bars.length > 0 && (
        <figure className="hourly-drops">
          <figcaption>
            <strong>{t("Lost probe connections per hour")}</strong>
            <span className="small">
              {t("{hours} h · {start} – {end}", {
                hours: bars.length,
                start: utcStamp(start),
                end: utcStamp(end),
              })}
            </span>
          </figcaption>
          <MiniBars
            bars={bars}
            format={number}
            xLabel={t("Hour (UTC)")}
            summary={t(
              "Drops of the probes of this zone that began in each of the last {hours} hours.",
              { hours: bars.length },
            )}
          />
        </figure>
      )}
      <span className="small brief-line">{t(DROPS_MEANS)}</span>
    </dd>
  );
}
