# Implementation Plan

## Overview

Five tasks fix the six bugs of the first real live run, then one final check. Each task writes its failing test first.

## Notes

Constraints for every task: no network, no fetch; test values are invented and no IODA or RIPEstat value appears in any test, fixture or doc. Do not touch `packages/engine`, `packages/adapters`, `packages/compact`, `reference/`, `validation/`, `catalog/`, the settings file, `apps/web`, `apps/radio`, the workflow, `scripts/live/zones.json`, the MCP tools or `docs/KIRO.md`. Do not regenerate `docs/KIRO.md` and leave `scripts/mcp-docs.test.ts` (it already fails without the git-ignored fixtures). Do not commit. If `task_update` refuses a status, write the code anyway, run the tests of each task before the next, and mark each task `[x]` here when its tests pass.

## Tasks

- [x] 1. Fix the leak check (bug 1)
  - In `scripts/live/no-raw.ts`, make `numbersIn` remove ISO dates with optional time (with `T` or a space), bare times, hex colours and `<style>…</style>` blocks before extracting digit runs. Make `restrictedValues` drop every value that a storable witness of the same `BuildInput` also produced: non-IODA level values, and for devices `n`, silent and `n` minus silent, each also summed per family and bin over zones. Keep `distinctive` as it is. Split a helper file if a file passes 150 lines.
  - In `scripts/live/no-raw.property.test.ts` add: restricted values [2053, 1.75, 7381] are not found in dates of 2053, `font-size:1.75rem` or `#5B7381` inside `<style>`, and each is found when written as data in JSON or HTML; with IODA levels {41234, 3017, 51234.5}, a `grid` level 41234 and a device `n` 3017, `restrictedValues` is exactly [51234.5]. The existing properties pass unchanged.
  - Run only `scripts/live/no-raw*` and `scripts/live/snapshot*` tests.
  - _Requirements: 1.1, 1.2, 2.1, 2.2, 3.1, 3.2_

- [x] 2. Read the source replies as they are (bugs 2, 3, 4)
  - [x] 2.1 Write the example tests first in the new `scripts/live/live-replies.test.ts` and see them fail
    - Madrid time in winter (`2026-12-02T19:40Z` gives `2026-12-02T20:40`) and in summer (`2026-07-02T19:40Z` gives `2026-07-02T21:40`).
    - The requested REE URL holds `start_date=2026-12-02T20:40&end_date=2026-12-03T04:40` for now = 1796269310.
    - An invented JSON:API reply in the real shape, reshaped, parses with `parseDemand`; its `real` points are in UTC (`03:40+01:00` gives `02:40Z`); `lastUpdate` is unaltered; `"Programada total"` is ignored; an unknown shape is stored unchanged and rejected by the adapter.
    - `Collector` with HTTP 400 and 404 for `public_power` fills `absent` with `energy-charts has no data for this zone (HTTP 400).` and `… (HTTP 404).`; a 500 stays in `note`.
    - A whole snapshot over the reshaped testkit probes has at least one beacon cell; ES shows demand of `real` with `sourceId ["ree"]` and the credit line "Source: Red Eléctrica de España. Last updated <last-update>"; a source that answered with an unreadable reply gets "It answered, but its reply could not be read."
    - _Requirements: 1.3, 1.4, 1.5, 1.6, 1.7, 2.3, 2.4, 2.5, 2.6, 2.7, 3.3, 3.4_
  - [x] 2.2 Implement the fixes
    - New pure file `scripts/live/ree-reshape.ts` with `reshapeRee` and `madridWallClock`. `Collector.take` gains an optional reshape step and an optional absent-status option; `SourceResult` gains `absent`; `getJson` reports the status. `sources-grid.ts` uses Madrid time, the reshape and the absent statuses (400, 404 for `public_power` only). `sources-atlas.ts` reads `geometry`. `testkit.ts` serves probes in the real shape. `to-state-sources.ts` gives the "could not be read" note and passes the absent reasons to the `grid` part. `packages/adapters` is not changed.
    - Run `scripts/live` tests other than `to-state*`: the new tests and the old ones pass.
    - _Requirements: 2.3, 2.4, 2.5, 2.6, 2.7, 3.3, 3.4_

- [x] 3. Use the engine's reference in the `grid` part (bug 5)
  - Write Property 7 in `scripts/live/to-state.property.test.ts` first: `reference` equals the median of non-null demand values in `[t − 5 h, t − 30 min)` when there are at least `sameDayMinBins` of them and the median is not 0, else null; `reference.observedAt` equals `demand.observedAt`; ratio = demand/reference when present, else null; a given absent reason becomes the no-feed `note`. See it fail.
  - In `scripts/live/to-state-grid.ts` use `sameDayBaseline(points, t, OBSERVATORY_WINDOW, settings)` of `@flatline/engine` at the bin of the latest demand; with no baseline give `reference`, `ratio` and `baseline` null and keep `demand` and `series`. Remove `REFERENCE_BINS` and `scripts/live/stats.ts`. Make `GridZone.reference` and `GridZone.ratio` `Fact | null` in `packages/catalog-types/src/state-types.ts` and accept null for those two only in `validate-state.ts` (`gridZone`), with a test. Keep `scripts/live/to-state.ts` at 150 lines or fewer.
  - Run `npm run live:docs` and check that `docs/API.md` changes only for the two nullable fields. Run the `scripts/live` and `packages/catalog-types` tests.
  - _Requirements: 1.8, 2.8, 3.5_

- [x] 4. Fix the Worker (bug 6)
  - Write the new `apps/worker/src/origin.test.ts` first: origin 404 gives 404 with "There is no such file in the live reading." and 502 gives 503; the origin request carries an `AbortSignal` and an abort gives 503; the preflight on `/mcp`, `/api/v1/state.json` and `/lite` gives 204 with the four headers; `GET /mcp` stays 405. See it fail.
  - `env.ts`: export `ORIGIN_TIMEOUT_MS = 8000`. `proxy.ts`: signal on every origin request, 404 apart from other failures, `readOrigin` still null for both. `index.ts`: the preflight answer. Update `index.property.test.ts` (the origin fails with a 500, not an empty origin) and `mcp/handler.property.test.ts` (`OPTIONS` leaves the 405 list).
  - Run the tests of `apps/worker`.
  - _Requirements: 1.9, 1.10, 1.11, 2.9, 2.10, 2.11, 3.6, 3.7_

- [x] 5. Final check and report
  - Run once `npm run -s typecheck`, `npm run -s lint` and `npm test`. Do not re-run or rewrite what already passes. The two `scripts/mcp-docs.test.ts` failures are known and named, not fixed.
  - Search the changed tests and docs to confirm that no IODA or RIPEstat value appears.
  - Write the final report: the list of files changed; for each bug the test that fails before and passes after; the counts of `npm test`; the line count of every changed source file (150 or fewer); the confirmation about IODA and RIPEstat values; anything not done and why.
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7_
