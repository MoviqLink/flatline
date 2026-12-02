// CLI entry for `npm run fixtures:fetch`. The only place that builds real deps.
import { exitCodeFor, run } from "./run.ts";

const report = await run({
  fetch: globalThis.fetch,
  pause: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
});

console.log(
  `downloaded: ${report.downloaded}, skipped: ${report.skipped}, failed: ${report.failed}`,
);
for (const f of report.failures) console.error(`failed: ${f.url} (${String(f.status)})`);
process.exitCode = exitCodeFor(report);
