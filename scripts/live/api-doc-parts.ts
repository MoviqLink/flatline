// The fixed prose of docs/API.md. The figures and the example are generated (build-api-doc.ts).
export const CLIENT_CONFIG = `{
  "mcpServers": {
    "flatline": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "https://<your-worker>.workers.dev/mcp"]
    }
  }
}`;

export const FILES_TABLE = `| Path | What it holds |
| --- | --- |
| \`/live/state.json\` | The live bundle: a replay bundle of kind \`live\`, 96 bins of 300 s ending at the last complete bin, every other bin dropped when the file would not fit its size budget. |
| \`/api/v1/state.json\` | The reading, digested for a control panel (below). |
| \`/api/v1/line/<ZONE>.txt\` | The long answer line of the zone, one line of plain text. |
| \`/api/v1/line/<ZONE>.short.txt\` | The short answer line. |
| \`/lite\`, \`/lite/<ZONE>\` | Plain HTML pages under 15,000 bytes, no script, for a phone on a weak signal. |
| \`/mcp\` | The same questions for a software agent. |
| \`/api/v1/status/<ZONE>.json\` | One country assessment with the reading timestamp and freshness. |
| \`/.well-known/agent-card.json\` | A2A 0.3 agent discovery and its advertised commands. |
| \`/a2a\` | JSON-RPC \`message/send\` accepts one user message with a text or data part. Ask for a two-letter country code or \`zones\`. A configured field gateway also understands \`node\`. |
| \`/api/v1/node.json\` | Optional field gateway. The latest power observation for one UPS installation. |
| \`/api/v1/node-events.json\` | Optional field gateway. The journal for that installation. |`;

export const PARTS_TABLE = `| Part | Content |
| --- | --- |
| \`reading\` | \`generatedAt\`, the window, the age after which the reading is stale (2,700 s), and counts: zones watched, zones at each level, zones with no reading. |
| \`zones\` | Per zone: name, level (\`none\`, \`watch\`, \`confirmed\` or \`no_reading\`), probability, kind (\`power\` or \`network\` with the two figures behind it), dark share with its interval, \`since\` (first bin of the current level), supporting blocks, missing witnesses, and the two lines. |
| \`grid\` | Per zone. \`operatorFeed: true\` means observed demand in the detector's eight-hour window and includes the reference, ratio and demand series. Otherwise \`operatorFeed: false\` and a note. \`generation\` and \`details\` may be present in either case. |
| \`devices\` | Listing and recent reporting counts by family and zone, and eight-hour reporting shares where available. Radio country figures omit ambiguous locators. A supplementary family may include public reference airport sites, with the station code, country, published coordinates and last report. Private sensor and receiver positions are outside the response. |
| \`sources\` | Per source: the time of its last observation, whether it answered in this snapshot, its credit line. A source that is only counted says so in \`note\`. |
| \`drops\` | Per zone with internet probes, over the eight hours of the window: how many times a probe went silent after reporting (\`drops\`), how many of those ended within thirty minutes (\`short\`), the part of the probe-time with the probe reporting (\`connected\`), the drops that began in each hour, the bin at which most probes dropped at once, and the areas of about 100 km with a drop. An area is listed only where five probes or more are registered, and is given by its centre, never by the place of a probe. |
| \`distributorOutages\` | Country entries provide \`status\` (\`published\`, \`stale\` or \`unavailable\`), the dataset \`updatedAt\` time, \`openUnplanned\` as an official Fact when recent, and the \`datasetUrl\`. Coverage can be regional. These notices are separate from the detector's estimate. |`;

export const NOTES = `- A figure is a Fact: \`value\`, \`unit\`, \`sourceId\`, \`observedAt\`, \`retrievedAt\`, \`certainty\`. Times are UTC epoch seconds in data.
- A zone with \`level: "no_reading"\` has no usable witness. It is never a normal reading.
- In a live reading, simultaneous probe losses stay at watch until actual national generation or demand corroborates the onset. \`zones[zone].powerCheck\` includes the latest completed intervals and the matching evidence, when available. It gives the source, UTC interval start, duration, observed MW and baseline MW. Generation is the sum of available components only when the interval is complete by the source rules. An older national reading does not corroborate a newly observed loss.
- \`since\` is the first bin of the current level. The \`SINCE\` of a line is the opening of the episode. They agree at the start of an episode.
- In \`generation\`, \`load\` is the demand and \`exchange\` the trade with the neighbours at the time of the mix (above zero the zone imports, below it exports); generation plus the exchange is close to the demand. The time is the latest for which the sources with a figure make up at least 95 % of the generation, each weighed by its own latest figure: usually a time with a figure for every source. A source with no figure at that time is not listed. The total adds only the figures above zero: a figure below zero is a plant taking power. Demand, trade across borders and what a store takes to charge are not generation. The figures carry their own time, which is often hours before the reading.
- Optional \`grid[zone].details\` holds the last known demand outside the detector window, latest net exchange (commercial for Energy-Charts, physical for RTE and Elexon), and frequency for Great Britain or Continental Europe (measured in Freiburg). Each optional figure has its own time and source. These fields are independent of demand coverage. Scheduled or failed requests can leave earlier displayed demand, exchange or generation in place with their original timestamps. These are context for display and never re-enter the detector.
- When RTE publishes the fields, \`details\` also holds intraday demand forecast, observed demand minus forecast, estimated CO₂ intensity of generation, battery charging and discharging as positive MW, and balance residual. Balance uses one observed interval: primary generation plus discharge and net physical imports, less pumping, battery charging and demand.
- \`details.energy\` sums measured load in MWh over the observed portions of a 48-hour request. \`since\` starts that window and \`covered\` gives its observed seconds. Missing intervals contribute no energy; this can be a partial total. Great Britain's Elexon demand product is a generation and positive-import measure, so it is excluded from this calculation.
- \`details.installed\` lists annual installed MW by technology, optionally with \`updatedAt\` and \`scope\`. The current generation figures are separate and have their own scope; Elexon covers Great Britain while a capacity entry marked \`united-kingdom\` covers the United Kingdom.
- Nothing in these files states when power will return. Recovery is shown only as \`recovering\`.
- A raw value of IODA or RIPEstat never appears. Their derived figures may.
- \`sensor-community\`, \`wspr\`, \`awc-metar\` and \`opensensemap\` contribute device counts independently of the detector. A missing count or stale source does not establish an outage. METAR covers one reference airport per watched country and openSenseMap counts fixed boxes by country; the source rules give each reporting window.
- A reading is stale when \`now - generatedAt\` exceeds \`staleAfterSeconds\`. A lite page cannot compute that without script, so it prints its time and says so.`;
