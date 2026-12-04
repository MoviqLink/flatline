import { findAll, type Finding, type SourceFile } from "./scan";

export interface UrlAllow {
  readonly path: RegExp;
  readonly url: RegExp;
  readonly reason: string;
}

/** Every URL that may appear, and why. Anything else is a request or a link to a foreign origin. */
export const URL_ALLOW_LIST: readonly UrlAllow[] = [
  {
    path: /^(?:src\/pages\/SiteInformation\.tsx|dist\/site\/assets\/index-[\w-]+\.js)$/,
    url: /^https:\/\/eur-lex\.europa\.eu\/eli\/reg\/2016\/679\/oj\/(?:spa|eng)$/,
    reason: "Official GDPR text, opened only by following the link on the privacy page",
  },
  {
    path: /^dist\/site\/repeticion-iberica\.html$/,
    url: /^(?:https:\/\/www\.entsoe\.eu\/publications\/blackout\/28-april-2025-iberian-blackout\/|http:\/\/scripts\.sil\.org\/OFL|https:\/\/github\.com\/jpt\/barlow)$/,
    reason: "Source attribution and the license of the font embedded in the separate replay",
  },
  {
    path: /./,
    url: /^http:\/\/www\.w3\.org\/2000\/svg$/,
    reason: "SVG xmlns namespace identifier, never requested",
  },
  {
    path: /^src\/test-support\/iberia-test-bundle\.ts$/,
    url: /^https:\/\/(?:www\.ree\.es|sensor\.community|wspr\.live|www\.entsoe\.eu\/publications\/blackout\/28-april-2025-iberian-blackout\/|example\.invalid\/test-data)$/,
    reason:
      "owner links of the witnesses and the Verified_Account source of the test bundle, rendered as plain <a href> text links",
  },
  {
    path: /^src\/data\/loaders\.test\.ts$/,
    url: /^(?:https:)?\/\/evil\.example\/x\.json$/,
    reason: "inputs the loader must refuse; they are never requested",
  },
  {
    path: /^dist\/site\/assets\/vendor-(?:react|maplibre)-[\w-]+\.js$/,
    url: /^http:\/\/www\.w3\.org\/(?:1999\/(?:xhtml|xlink)|1998\/Math\/MathML|XML\/1998\/namespace)$/,
    reason: "XML namespace identifiers inside the React and MapLibre bundles, never requested",
  },
  {
    path: /^dist\/site\/sources\.json$/,
    url: /^https:\/\/(?:atlas\.ripe\.net|ioda\.inetintel\.cc\.gatech\.edu|stat\.ripe\.net|sensor\.community|wspr\.live|energy-charts\.info|www\.ree\.es|odre\.opendatasoft\.com|bmrs\.elexon\.co\.uk)$/,
    reason:
      "owner links of the witnesses, written by the build from docs/SOURCES.md and rendered as plain <a href> text links",
  },
  {
    path: /^dist\/site\/sources\.json$/,
    url: /^https:\/\/www\.openstreetmap\.org\/copyright$/,
    reason: "OpenStreetMap copyright and licence link in Credits, never requested by the map",
  },
  {
    path: /^dist\/site\/assets\/vendor-react-/,
    url: /^https:\/\/react\.dev\/errors\/$/,
    reason: "prefix of the React production error message, shown as text in the console only",
  },
  {
    path: /^dist\/site\/assets\/vendor-maplibre-[\w-]+\.js$/,
    url: /^https:\/\/(?:maplibre\.invalid\/|maplibre\.org\/|github\.com\/mapbox\/mapbox-gl-js\/issues\/2907|wiki\.openstreetmap\.org\/wiki\/This_map_requires_WebGL)$/,
    reason:
      "MapLibre internals: a placeholder base for URL parsing, the attribution link (a plain <a href>), and two help texts in comments and errors; none is requested",
  },
  {
    path: /^dist\/site\/assets\/maplibre-gl-worker-[\w-]+\.js$/,
    url: /^https:\/\/github\.com\/(?:maplibre\/maplibre-gl-js\/blob\/v[\d.]+\/LICENSE\.txt|mapbox\/mapbox-gl-js\/issues\/2907)$/,
    reason:
      "the map library's worker: its licence link in a comment and a help text in an error; neither is requested",
  },
  {
    path: /^dist\/site\/catalog\/[\w-]+\.json$/,
    url: /^https:\/\/[^\s"]+$/,
    reason:
      "replay bundles: the owner link of each series and the source of the Verified_Account (reference/onsets-verified.json), rendered as plain <a href> text links and never requested",
  },
  {
    path: /^src\/pages\/SourcesPage\.test\.tsx$/,
    url: /^https:\/\/example\.org\/[\w$.{}-]+$/,
    reason: "owner link of a fake witness, asserted as an <a href> only",
  },
];

const URL_PATTERN =
  /https?:\/\/[^\s"'`)<>\\]+|(?<=["'(=])\/\/[a-z0-9-]+\.[a-z0-9.-]+[^\s"'`)<>]*/gi;

/** Requirement 22.3. Foreign origins: no URL outside the allow-list. */
export function foreignUrlFindings(
  files: readonly SourceFile[],
  allow: readonly UrlAllow[] = URL_ALLOW_LIST,
): Finding[] {
  return files.flatMap((f) =>
    findAll(f, URL_PATTERN).filter(
      (hit) => !allow.some((a) => a.path.test(f.path) && a.url.test(hit.match)),
    ),
  );
}
