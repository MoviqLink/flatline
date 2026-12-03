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
| \`/mcp\` | The same questions for a software agent. |`;

export const PARTS_TABLE = `| Part | Content |
| --- | --- |
| \`reading\` | \`generatedAt\`, the window, the age after which the reading is stale (2,700 s), and counts: zones watched, zones at each level, zones with no reading. |
| \`zones\` | Per zone: name, level (\`none\`, \`watch\`, \`confirmed\` or \`no_reading\`), probability, kind (\`power\` or \`network\` with the two figures behind it), dark share with its interval, \`since\` (first bin of the current level), supporting blocks, missing witnesses, and the two lines. |
| \`grid\` | Per zone where an operator publishes demand through an adapter: latest demand, the reference it is compared with (the engine's own baseline at that bin), their ratio and the last eight hours. Where the engine has no baseline there, for example an hourly series, \`reference\`, \`ratio\` and \`baseline\` are null. Otherwise \`operatorFeed: false\` and a sentence. |
| \`devices\` | Per family of devices: how many reported in the last bin and how many are expected, over the watch list and per zone, and the reporting share per zone for eight hours. |
| \`sources\` | Per source: the time of its last observation, whether it answered in this snapshot, its credit line. |`;

export const NOTES = `- A figure is a Fact: \`value\`, \`unit\`, \`sourceId\`, \`observedAt\`, \`retrievedAt\`, \`certainty\`. Times are UTC epoch seconds in data.
- A zone with \`level: "no_reading"\` has no usable witness. It is never a normal reading.
- A zone cannot be \`confirmed\` from one block of witnesses alone. That is the engine's rule.
- \`since\` is the first bin of the current level. The \`SINCE\` of a line is the opening of the episode. They agree at the start of an episode.
- Nothing in these files states when power will return. Recovery is shown only as \`recovering\`.
- A raw value of IODA or RIPEstat never appears. Their derived figures may.
- A reading is stale when \`now - generatedAt\` exceeds \`staleAfterSeconds\`. A lite page cannot compute that without script, so it prints its time and says so.`;
