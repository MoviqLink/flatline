import { useRef, useState, type CSSProperties, type ReactElement } from "react";
import { zoneName } from "../../copy/zone-name.js";
import { useNightIndex } from "./useNightIndex.js";
import type { FetchLike } from "../../data/loaders.js";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { nightImageUrl, type NightImage } from "./satellite.js";
import { SATELLITE_COPY } from "./satellite-copy.js";
import { paintNightImage } from "./night-color.mjs";
import satelliteAreas from "../../../../../scripts/live/satellite-areas.json?raw";
import "./brief-satellite.css";

const STALE_MS = 3 * 86_400_000;
const AREAS: Readonly<Record<string, readonly [number, number, number, number]>> =
  JSON.parse(satelliteAreas);

export function BriefSatellite(props: {
  readonly zone: string;
  readonly refreshKey?: string | undefined;
  readonly fetchImpl?: FetchLike;
}): ReactElement {
  const images = useNightIndex(props.refreshKey, props.fetchImpl);
  return (
    <SatelliteImage
      zone={props.zone}
      image={images?.[props.zone] ?? null}
      loading={images === null}
    />
  );
}

export function SatelliteImage(props: {
  readonly zone: string;
  readonly image: NightImage | null;
  readonly loading: boolean;
}): ReactElement {
  const { language } = useLanguage();
  const copy = SATELLITE_COPY[language];
  const canvas = useRef<HTMLCanvasElement>(null);
  const [enhancedUrl, setEnhancedUrl] = useState<string | null>(null);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const image = props.image ?? undefined;
  const url = image === undefined ? null : nightImageUrl(props.zone, image.date);
  const name = props.zone === "US" ? copy.us : zoneName(props.zone, language);
  const stale = image !== undefined && Date.now() - Date.parse(image.date) >= STALE_MS;
  const formattedDate = new Intl.DateTimeFormat(language, { dateStyle: "long", timeZone: "UTC" });
  const decimal = new Intl.NumberFormat(language, { maximumFractionDigits: 2 });
  const degrees = (value: number, positive: string, negative: string) =>
    `${decimal.format(Math.abs(value))}° ${value < 0 ? negative : positive}`;
  const area = AREAS[props.zone];
  return (
    <section className="card brief-satellite" aria-label={copy.title} data-brief="satellite">
      <h3>{copy.title}</h3>
      {image === undefined || url === null || failedUrl === url ? (
        <p>{props.loading ? copy.loading : copy.none}</p>
      ) : (
        <>
          <figure
            style={
              {
                "--satellite-frame-max": `min(560px, ${(420 * image.width) / image.height}px, ${(55 * image.width) / image.height}vh)`,
              } as CSSProperties
            }
          >
            <div className="satellite-viewport">
              <img
                hidden={enhancedUrl === url}
                src={url}
                alt={`${copy.alt} ${name}`}
                width={image.width}
                height={image.height}
                loading="lazy"
                decoding="async"
                onLoad={(event) => {
                  if (canvas.current && paintNightImage(event.currentTarget, canvas.current)) {
                    setEnhancedUrl(url);
                  }
                }}
                onError={() => setFailedUrl(url)}
              />
              <canvas
                ref={canvas}
                hidden={enhancedUrl !== url}
                role="img"
                aria-label={copy.alt + " " + name}
              />
              <span className="satellite-reticle" aria-hidden="true">
                <span />
                <span />
                <span />
                <span />
              </span>
            </div>
            <figcaption className="satellite-caption small">
              <div>
                <strong>{name}</strong>
                <span>NASA GIBS · VIIRS / NOAA-20</span>
                <span>{copy.radiance}</span>
              </div>
              <dl>
                <div>
                  <dt>{copy.date}</dt>
                  <dd>
                    <time dateTime={image.date}>{formattedDate.format(new Date(image.date))}</time>
                    {stale && <> · {copy.age}</>}
                  </dd>
                </div>
                {image.acquiredAt !== null && (
                  <div>
                    <dt>{copy.exact}</dt>
                    <dd>
                      <time dateTime={image.acquiredAt}>{image.acquiredAt.slice(11, 16)}</time>
                    </dd>
                  </div>
                )}
                {area && (
                  <>
                    <div>
                      <dt>{copy.latitude}</dt>
                      <dd>
                        {degrees(area[1], "N", "S")} – {degrees(area[3], "N", "S")}
                      </dd>
                    </div>
                    <div>
                      <dt>{copy.longitude}</dt>
                      <dd>
                        {degrees(area[0], "E", copy.west)} – {degrees(area[2], "E", copy.west)}
                      </dd>
                    </div>
                  </>
                )}
              </dl>
            </figcaption>
          </figure>
          {image.acquiredAt === null && <p className="small">{copy.noTime}</p>}
          <p>{copy.clouds}</p>
        </>
      )}
    </section>
  );
}
