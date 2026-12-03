// The owner link of each witness, from docs/SOURCES.md. Shown next to "Raw series not stored
// here": the bundle carries no raw series, and IODA and RIPEstat payloads may not be stored.
export const OWNER_URLS: Readonly<Record<string, string>> = {
  "ripe-atlas": "https://atlas.ripe.net/",
  ioda: "https://ioda.inetintel.cc.gatech.edu/",
  ripestat: "https://stat.ripe.net/",
  "sensor-community": "https://sensor.community/",
  wspr: "https://wspr.live/",
  "energy-charts": "https://www.energy-charts.info/",
  ree: "https://www.ree.es/",
};
