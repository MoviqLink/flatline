# Implementation Plan: workspace

## Overview

Bootstrap the repository as a working TypeScript npm-workspaces monorepo with four packages, shared tooling, and a passing `npm install && npm run lint && npm run typecheck && npm test` pipeline. No feature code is introduced.

## Task Dependency Graph

```json
{
  "waves": [
    {"id": 0, "tasks": ["1.1", "1.2", "1.3", "1.4", "1.5", "1.6", "1.7"]},
    {"id": 1, "tasks": ["2.1", "2.2", "2.3", "2.4", "2.5"]},
    {"id": 2, "tasks": ["3.1", "3.2", "3.3", "3.4", "3.5"]},
    {"id": 3, "tasks": ["4.1", "4.2", "4.3", "4.4", "4.5", "5.1", "5.2", "5.3", "5.4", "5.5"]},
    {"id": 4, "tasks": ["6.1", "6.2", "6.3", "6.4", "6.5", "6.6", "6.7"]}
  ]
}
```

Wave 0 creates all root configuration files. Wave 1 scaffolds the engine package. Wave 2 scaffolds adapters (which depends on engine). Wave 3 scaffolds web and worker in parallel (both depend on engine and adapters). Wave 4 updates the README and verifies the full pipeline.

## Notes

- Do not modify `reference/`, `fixtures/`, `docs/SOURCES.md`, `.kiro/steering/`, or `LICENSE`.
- Property test files (`*.property.test.ts`) are picked up by the shared Vitest config — no extra config needed per package.
- The stub scripts for `validate` and `fixtures:fetch` intentionally exit 1; this is the correct behaviour for unimplemented stubs.

## Relevant Files

- `package.json` — root manifest with workspaces, scripts, and dev dependencies
- `tsconfig.base.json` — shared TypeScript compiler options
- `tsconfig.json` — root project-references file
- `vitest.config.ts` — Vitest configuration covering all packages
- `eslint.config.ts` — ESLint flat config with boundary rules
- `.prettierrc` — Prettier options
- `.nvmrc` — Node version pin
- `packages/engine/package.json`
- `packages/engine/tsconfig.json`
- `packages/engine/src/index.ts`
- `packages/engine/src/index.test.ts`
- `packages/engine/src/index.property.test.ts`
- `packages/adapters/package.json`
- `packages/adapters/tsconfig.json`
- `packages/adapters/src/index.ts`
- `packages/adapters/src/index.test.ts`
- `packages/adapters/src/index.property.test.ts`
- `apps/web/package.json`
- `apps/web/tsconfig.json`
- `apps/web/src/index.ts`
- `apps/web/src/index.test.ts`
- `apps/web/src/index.property.test.ts`
- `apps/worker/package.json`
- `apps/worker/tsconfig.json`
- `apps/worker/src/index.ts`
- `apps/worker/src/index.test.ts`
- `apps/worker/src/index.property.test.ts`
- `README.md` — add "Develop" section

## Tasks

- [x] 1. Create root configuration files
  - [x] 1.1 Write `package.json` at the root with `"private": true`, `"type": "module"`, the four workspaces, all dev dependencies (TypeScript, Vitest, fast-check, ESLint, typescript-eslint, Prettier), and the six scripts (`test`, `lint`, `typecheck`, `build`, `validate`, `fixtures:fetch`). The two stub scripts must exit 1 with the message "not built yet".
    - **Requires:** Requirements 1.1, 1.2, 1.5
  - [x] 1.2 Write `tsconfig.base.json` with `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `target: "ES2022"`, `module: "ES2022"`, `moduleResolution: "bundler"`, `declaration: true`, `declarationMap: true`, `sourceMap: true`.
    - **Requires:** Requirements 1.3
  - [x] 1.3 Write the root `tsconfig.json` as a project-references file that lists all four packages under `references`.
    - **Requires:** Requirements 1.3
  - [x] 1.4 Write `vitest.config.ts` with `include` globs covering `packages/*/src/**/*.test.ts` and `apps/*/src/**/*.test.ts`.
    - **Requires:** Requirements 1.4
  - [x] 1.5 Write `eslint.config.ts` using `typescript-eslint` flat config, adding `no-restricted-imports` overrides for the engine boundary (no adapters, apps, scripts) and the adapters boundary (no apps).
    - **Requires:** Requirements 1.6, 1.7
  - [x] 1.6 Write `.prettierrc` with `semi: true`, `singleQuote: false`, `trailingComma: "all"`, `printWidth: 100`, `tabWidth: 2`.
    - **Requires:** Requirements 1.6
  - [x] 1.7 Write `.nvmrc` containing `24`.
    - **Requires:** Requirements 1.8

- [x] 2. Scaffold `packages/engine`
  - [x] 2.1 Write `packages/engine/package.json` with `name: "@flatline/engine"`, `type: "module"`, `exports: { ".": { "import": "./dist/index.js", "types": "./dist/index.d.ts" } }`, and `main: "./dist/index.js"`.
    - **Requires:** Requirements 2.1
  - [x] 2.2 Write `packages/engine/tsconfig.json` extending `../../tsconfig.base.json` with `composite: true`, `rootDir: "src"`, `outDir: "dist"`.
    - **Requires:** Requirements 2.4
  - [x] 2.3 Write `packages/engine/src/index.ts` exporting `export function identity<T>(x: T): T { return x; }`.
    - **Requires:** Requirements 2.2
  - [x] 2.4 Write `packages/engine/src/index.test.ts` with one `it` block that asserts `identity(42) === 42`.
    - **Requires:** Requirements 2.3
  - [x] 2.5 Write `packages/engine/src/index.property.test.ts` with one `fc.assert(fc.property(fc.anything(), x => identity(x) === x))`.
    - **Requires:** Requirements 2.3
    - **Property test**

- [x] 3. Scaffold `packages/adapters`
  - [x] 3.1 Write `packages/adapters/package.json` with `name: "@flatline/adapters"`, `type: "module"`, proper exports, and `@flatline/engine` in dependencies.
    - **Requires:** Requirements 3.1
  - [x] 3.2 Write `packages/adapters/tsconfig.json` extending `../../tsconfig.base.json` with `composite: true`, `rootDir: "src"`, `outDir: "dist"`.
    - **Requires:** Requirements 3.4
  - [x] 3.3 Write `packages/adapters/src/index.ts` exporting `export function passthrough<T>(x: T): T { return x; }`.
    - **Requires:** Requirements 3.2
  - [x] 3.4 Write `packages/adapters/src/index.test.ts` with one assertion: `passthrough("hello") === "hello"`.
    - **Requires:** Requirements 3.3
  - [x] 3.5 Write `packages/adapters/src/index.property.test.ts` with one `fc.assert(fc.property(fc.anything(), x => passthrough(x) === x))`.
    - **Requires:** Requirements 3.3
    - **Property test**

- [x] 4. Scaffold `apps/web`
  - [x] 4.1 Write `apps/web/package.json` with `name: "@flatline/web"`, `type: "module"`, proper exports, and `@flatline/engine` and `@flatline/adapters` in dependencies.
    - **Requires:** Requirements 4.1
  - [x] 4.2 Write `apps/web/tsconfig.json` extending `../../tsconfig.base.json` with `composite: true`, `rootDir: "src"`, `outDir: "dist"`.
    - **Requires:** Requirements 4.4
  - [x] 4.3 Write `apps/web/src/index.ts` exporting `export function stub(): string { return "web"; }`.
    - **Requires:** Requirements 4.2
  - [x] 4.4 Write `apps/web/src/index.test.ts` with one assertion: `stub() === "web"`.
    - **Requires:** Requirements 4.3
  - [x] 4.5 Write `apps/web/src/index.property.test.ts` with one `fc.assert(fc.property(fc.constant(undefined), () => stub() === "web"))`.
    - **Requires:** Requirements 4.3
    - **Property test**

- [x] 5. Scaffold `apps/worker`
  - [x] 5.1 Write `apps/worker/package.json` with `name: "@flatline/worker"`, `type: "module"`, proper exports, and `@flatline/engine` and `@flatline/adapters` in dependencies.
    - **Requires:** Requirements 5.1
  - [x] 5.2 Write `apps/worker/tsconfig.json` extending `../../tsconfig.base.json` with `composite: true`, `rootDir: "src"`, `outDir: "dist"`.
    - **Requires:** Requirements 5.4
  - [x] 5.3 Write `apps/worker/src/index.ts` exporting `export function stub(): string { return "worker"; }`.
    - **Requires:** Requirements 5.2
  - [x] 5.4 Write `apps/worker/src/index.test.ts` with one assertion: `stub() === "worker"`.
    - **Requires:** Requirements 5.3
  - [x] 5.5 Write `apps/worker/src/index.property.test.ts` with one `fc.assert(fc.property(fc.constant(undefined), () => stub() === "worker"))`.
    - **Requires:** Requirements 5.3
    - **Property test**

- [x] 6. Update README and verify pipeline
  - [x] 6.1 Add a "Develop" section to `README.md` documenting `npm install`, `npm test`, `npm run lint`, `npm run typecheck`, and `npm run build` in that order.
    - **Requires:** Requirements 6.1
  - [x] 6.2 Run `npm install` from the root and confirm it exits 0.
    - **Requires:** Requirements 8.1
  - [x] 6.3 Run `npm run lint` and fix any reported errors until it exits 0.
    - **Requires:** Requirements 8.1
  - [x] 6.4 Run `npm run typecheck` and fix any type errors until it exits 0.
    - **Requires:** Requirements 8.1
  - [x] 6.5 Run `npm test` and confirm all tests pass.
    - **Requires:** Requirements 8.1
  - [x] 6.6 Run `npm run validate` and confirm it exits 1 with "not built yet".
    - **Requires:** Requirements 8.2
  - [x] 6.7 Run `npm run fixtures:fetch` and confirm it exits 1 with "not built yet".
    - **Requires:** Requirements 8.3
