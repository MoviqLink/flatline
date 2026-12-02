# Requirements Document

## Introduction

The repository is currently a skeleton. This spec turns it into a working TypeScript npm-workspaces monorepo with four packages, shared tooling, and a passing `npm install && npm run lint && npm run typecheck && npm test` pipeline. No feature code is included; every later spec adds behaviour on top of this foundation.

## Requirements

### 1. Monorepo root

1.1 The root `package.json` declares `"workspaces": ["packages/engine", "packages/adapters", "apps/web", "apps/worker"]` and `"type": "module"`.

1.2 The root `package.json` exposes the scripts `test`, `lint`, `typecheck`, and `build`, which each run the equivalent npm workspace command across all packages, plus `validate` and `fixtures:fetch` as stub scripts that exit with code 1 and print "not built yet".

1.3 The root-level `tsconfig.json` sets `"strict": true`, `"noUncheckedIndexedAccess": true`, `"exactOptionalPropertyTypes": true`, targets ES2022, and uses `"moduleResolution": "bundler"`. All four workspace packages reference this root config via `"extends"`.

1.4 Vitest is installed at the root and configured (in `vitest.config.ts`) to find `**/*.test.ts` and `**/*.property.test.ts` across all workspaces.

1.5 fast-check is installed at the root as a dev dependency.

1.6 ESLint (flat config, `typescript-eslint`) and Prettier are installed at the root with a single `eslint.config.ts` and a `.prettierrc` that all packages inherit. No `.eslintrc.*` files exist.

1.7 A custom ESLint rule (or a path-alias no-restricted-imports rule) enforces the import boundary from `structure.md`: `packages/engine` may not import from `packages/adapters`, any `apps/*`, or `scripts/`; `packages/adapters` may not import from any `apps/*`.

1.8 Node 24 is specified via an `.nvmrc` file at the root containing `24`.

1.9 The `.editorconfig` already present in the repository is left unchanged.

### 2. Package: `packages/engine`

2.1 The package has a `package.json` with `"name": "@flatline/engine"`, `"type": "module"`, and exports its public surface via the `"exports"` field.

2.2 The package contains a single exported function `identity<T>(x: T): T` in `src/index.ts` as a placeholder, so that the TypeScript build proves the pipeline compiles.

2.3 The package contains one Vitest example test (`src/index.test.ts`) and one fast-check property test (`src/index.property.test.ts`) that both pass.

2.4 The package has its own `tsconfig.json` that extends the root config and sets `"rootDir": "src"` and `"outDir": "dist"`.

### 3. Package: `packages/adapters`

3.1 The package has a `package.json` with `"name": "@flatline/adapters"`, `"type": "module"`, and exports its public surface via the `"exports"` field. It lists `@flatline/engine` as a dependency.

3.2 The package contains a single exported function `passthrough<T>(x: T): T` in `src/index.ts` as a placeholder.

3.3 The package contains one Vitest example test and one fast-check property test that both pass.

3.4 The package has its own `tsconfig.json` matching the pattern in requirement 2.4.

### 4. Package: `apps/web`

4.1 The package has a `package.json` with `"name": "@flatline/web"`, `"type": "module"`. It lists `@flatline/engine` and `@flatline/adapters` as dependencies.

4.2 The package contains a single exported function `stub(): string` returning `"web"` in `src/index.ts`.

4.3 The package contains one Vitest example test and one fast-check property test that both pass.

4.4 The package has its own `tsconfig.json` matching the pattern in requirement 2.4.

### 5. Package: `apps/worker`

5.1 The package has a `package.json` with `"name": "@flatline/worker"`, `"type": "module"`. It lists `@flatline/engine` and `@flatline/adapters` as dependencies.

5.2 The package contains a single exported function `stub(): string` returning `"worker"` in `src/index.ts`.

5.3 The package contains one Vitest example test and one fast-check property test that both pass.

5.4 The package has its own `tsconfig.json` matching the pattern in requirement 2.4.

### 6. README

6.1 The existing `README.md` gains a "Develop" section that documents, in order: `npm install`, `npm test`, `npm run lint`, `npm run typecheck`, and `npm run build`. No other sections are changed.

### 7. Protected paths

7.1 The files `reference/`, `fixtures/`, `docs/SOURCES.md`, the files in `.kiro/steering/`, and `LICENSE` are not modified.

### 8. Acceptance

8.1 On a clean clone, the command sequence `npm install && npm run lint && npm run typecheck && npm test` completes with exit code 0 and no errors.

8.2 `npm run validate` exits with code 1 and prints "not built yet".

8.3 `npm run fixtures:fetch` exits with code 1 and prints "not built yet".
