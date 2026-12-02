---
inclusion: always
---

# Technology

## Stack

- TypeScript with `strict` on, ES modules, Node 24, npm workspaces. No pnpm, bun or docker on the build machine.
- `packages/engine`: pure functions only. No network, no file system, no `Date.now()`. Time and data are arguments. It runs unchanged in Node, in a Cloudflare Worker and in the browser.
- `packages/adapters`: one module per witness. An adapter turns a raw payload into the common `Observation` shape. It is tested against recorded payloads in `fixtures/`, never against the live network.
- `apps/web`: Vite + React + MapLibre GL JS. Country and region shapes are static files. No tile server and no API key.
- `apps/worker`: one Cloudflare Worker (wrangler 4). It serves the web build as static assets, runs a one-minute cron, exposes `/api/*`, renders `/lite` as plain HTML and receives sentinel reports.
- Storage: a Durable Object with SQLite, or D1. One row per time bin and source (a JSON blob), not one row per zone.
- Tests: Vitest for examples, fast-check for properties. Property tests sit next to the code as `*.property.test.ts`.

## Cloudflare free-plan budget (hard limits)

- 10 ms CPU and 50 subrequests per invocation. 5 cron triggers per account.
- 100,000 requests and 100,000 rows written per day.

Design for these: small payloads, precomputed lookup tables, no large JSON parsing in the Worker. Anything heavy runs at build time or in the browser. The web app can recompute the evidence itself from the open sources that allow cross-origin reads.

## Conventions

- Timestamps are UTC epoch seconds in data and ISO 8601 in output.
- Zones use ISO 3166-1 alpha-2 for countries and the source's own code for regions.
- No secrets in the repository. Version 1 needs no API key.
- Scripts: `npm test`, `npm run validate` (rebuilds the scoreboard), `npm run build`, `npm run deploy`.
- English only: code, comments, commits, docs and UI.
- Read `docs/SOURCES.md` before touching an adapter. It holds the endpoints, payload shapes and caveats that were checked by hand.
