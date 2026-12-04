import type { ReactElement } from "react";
import { SUPPLY_SOURCES } from "../copy/supply-record.js";
import { useLanguage } from "../i18n/LanguageContext.js";

export const satelliteCredit =
  "We acknowledge the use of imagery provided by services from NASA's Global Imagery Browse Services (GIBS), part of NASA's Earth Science Data and Information System (ESDIS).";
const worldAtlasLicence = `Copyright 2013-2019 Michael Bostock

Permission to use, copy, modify, and/or distribute this software for any purpose
with or without fee is hereby granted, provided that the above copyright notice
and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND
FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS
OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER
TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF
THIS SOFTWARE.`;

export const NATURAL_EARTH_CREDIT = "Made with Natural Earth";
export const ISC_NOTICE =
  "The world-atlas package is distributed under the ISC licence. Natural Earth data is in the public domain.";

export function SupplyCredits(): ReactElement {
  const { t } = useLanguage();
  return (
    <div>
      <h3>{t("Electricity supply records")}</h3>
      <ul className="rows">
        {Object.values(SUPPLY_SOURCES).map(({ publisher, document }) => (
          <li key={publisher}>
            {publisher} · {document}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SatelliteCredits(): ReactElement {
  return (
    <div className="card">
      <h3>NOAA-20 VIIRS</h3>
      <p className="small" lang="en">
        {satelliteCredit}
      </p>
    </div>
  );
}

export function MapCredits({ osmUrl }: { readonly osmUrl?: string | undefined }): ReactElement {
  const { t } = useLanguage();
  const openStreetMap = <>&copy; OpenStreetMap contributors</>;
  return (
    <>
      <ul className="rows">
        <li>
          <strong data-field="natural-earth">{t(NATURAL_EARTH_CREDIT)}</strong>
          <br />
          {t("Administrative boundaries from Natural Earth at 1:10m. Public domain.")}
        </li>
        <li>
          {osmUrl ? (
            <a href={osmUrl} rel="noreferrer">
              {openStreetMap}
            </a>
          ) : (
            openStreetMap
          )}
          {" · Open Database Licence (ODbL) 1.0"}
        </li>
        <li>
          {t(
            "Barcelona street data comes from the Barcelona Bus Map archive edition of 9 September 2026.",
          )}
        </li>
        <li>{t("IANA Time Zone Database (tzdb). Public domain.")}</li>
      </ul>
      <details className="credit-source__terms">
        <summary>{t("world-atlas ISC licence")}</summary>
        <p data-field="isc" className="small">
          {t(ISC_NOTICE)}
        </p>
        <p className="small" lang="en">
          {worldAtlasLicence}
        </p>
      </details>
    </>
  );
}
