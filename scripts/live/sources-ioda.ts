// IODA and RIPEstat. The endpoints, windows and headers are those of `npm run fixtures:fetch`:
// its `buildJobs` makes the URLs, here for a window that ends now. Their payloads stay in memory.
import { IODA_HOST, PAUSE_MS, buildJobs } from "../fixtures-fetch/run.ts";
import { Collector } from "./http.ts";
import type { FetchDeps, SourceResult } from "./http.ts";
import { isoSeconds } from "./fetch-window.ts";
import type { LiveWindow } from "./fetch-window.ts";
import { LIVE_EVENT } from "./to-build-input.ts";

export async function fetchIodaAndRipestat(
  deps: FetchDeps,
  zones: readonly string[],
  window: LiveWindow,
): Promise<SourceResult[]> {
  const jobs = buildJobs([
    { id: LIVE_EVENT, assumedOnsetUtc: isoSeconds(window.onset), countries: [...zones] },
  ]).filter((j) => !j.target.includes(".minus"));
  const ioda = new Collector("ioda");
  const stat = new Collector("ripestat");
  let sentToIoda = false;
  for (const job of jobs) {
    const isIoda = job.host === IODA_HOST;
    if (isIoda && sentToIoda) await deps.pause(PAUSE_MS);
    if (isIoda) sentToIoda = true;
    await (isIoda ? ioda : stat).take(
      deps,
      job.url,
      job.target,
      job.target.split("/").pop() ?? job.target,
    );
  }
  return [ioda.result(), stat.result()];
}
