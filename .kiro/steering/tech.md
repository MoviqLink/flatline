---
inclusion: always
---

# Technology

## Stack

- TypeScript with `strict` on, ES modules, Node 24, npm workspaces. No pnpm, bun or docker on the build machine.
- `packages/engine`: pure functions only. No network, no file system, no `Date.now()`. Time and data are arguments. It runs unchanged in Node, in a Cloudflare Worker and in the browser.
- `packages/adapters`: one module per witness. An adapter turns a raw payload into the common `Observation` shape. It is tested against recorded payloads in `fixtures/`, never against the live network.
- `apps/web`: Vite + React + MapLibre GL JS. Country and region shapes are static files. No tile server and no API key.
- `apps/worker`: one Cloudflare Worker (wrangler 4). It serves the web build as static assets, serves the files of the live reading (`/live/*`, `/api/*`, `/lite*`) by fetching them from `LIVE_ORIGIN` and caching them for 60 seconds, and answers `/mcp` for software agents. It has no cron, no storage and no key.
- Live reading: a scheduled workflow (every 15 minutes) runs `npm run live:snapshot`. It fetches the last hours from the public sources, runs the engine and writes plain files (`live-out/`: JSON, one text line per zone, `/lite` pages). It publishes them as the only commit of the branch `live`. There is no database: the files are the storage, and the Worker only reads them.
- Tests: Vitest for examples, fast-check for properties. Property tests sit next to the code as `*.property.test.ts`.

## Cloudflare free-plan budget (hard limits)

- 10 ms CPU and 50 subrequests per invocation. 5 cron triggers per account.
- 100,000 requests and 100,000 rows written per day.

Design for these: small payloads, precomputed lookup tables, no large JSON parsing in the Worker. Anything heavy runs at build time or in the browser. The web app can recompute the evidence itself from the open sources that allow cross-origin reads.

## Conventions

- Timestamps are UTC epoch seconds in data and ISO 8601 in output.
- Zones use ISO 3166-1 alpha-2 for countries and the source's own code for regions.
- No secrets in the repository. Version 1 needs no API key.
- Scripts: `npm test`, `npm run validate` (rebuilds the scoreboard), `npm run live:snapshot` (the live reading), `npm run build`, `npm run deploy`.
- English only: code, comments, commits, docs and UI.
- Read `docs/SOURCES.md` before touching an adapter. It holds the endpoints, payload shapes and caveats that were checked by hand.
