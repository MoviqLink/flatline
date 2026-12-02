# Design Document

## Overview

This document describes the file layout, configuration choices, and conventions used to satisfy the workspace requirements. The goal is a minimal, clean monorepo foundation. No runtime feature code is introduced.

## Architecture

The repository uses npm workspaces with four packages arranged in two layers:

```
packages/engine      ← pure functions, no external dependencies
packages/adapters    ← depends on engine only
apps/web             ← depends on engine and adapters
apps/worker          ← depends on engine and adapters
```

All tooling (TypeScript, Vitest, fast-check, ESLint, Prettier) is installed once at the root so each package stays lean.

## Components and Interfaces

### Root `package.json`

- `"private": true` to prevent accidental publish.
- `"workspaces"` array in the order above.
- `"type": "module"` so `.js` files are treated as ES modules everywhere.
- Scripts section:

| Script | Command |
|---|---|
| `test` | `vitest run` |
| `lint` | `eslint .` |
| `typecheck` | `tsc --noEmit` |
| `build` | `tsc -b` |
| `validate` | `node -e "console.error('not built yet'); process.exit(1)"` |
| `fixtures:fetch` | `node -e "console.error('not built yet'); process.exit(1)"` |

### TypeScript configuration

A three-tier hierarchy keeps things DRY:

1. **`tsconfig.base.json`** at the root holds all compiler options (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `target: "ES2022"`, `module: "ES2022"`, `moduleResolution: "bundler"`, `declaration: true`, `declarationMap: true`, `sourceMap: true`).
2. **`tsconfig.json`** at the root is a project-references file that lists all four packages as references. Running `tsc --noEmit` or `tsc -b` from the root builds and checks everything.
3. **Per-package `tsconfig.json`** files extend `../../tsconfig.base.json` (or `../tsconfig.base.json` for `packages/*`), set `rootDir: "src"` and `outDir: "dist"`, and enable `composite: true` for project references.

### Vitest configuration

`vitest.config.ts` at the root:

```ts
import { defineConfig } from "vitest/config";
export default defineConfig({
  test: {
    include: ["packages/*/src/**/*.test.ts", "apps/*/src/**/*.test.ts"],
  },
});
```

This covers both `*.test.ts` and `*.property.test.ts` with one glob. No separate Vitest config per package.

### ESLint flat configuration

`eslint.config.ts` at the root uses `typescript-eslint` and adds one `no-restricted-imports` rule per boundary:

- In `packages/engine/**`: deny imports matching `@flatline/adapters`, `@flatline/web`, `@flatline/worker`, or relative paths into those directories.
- In `packages/adapters/**`: deny imports matching `@flatline/web`, `@flatline/worker`.

The rule uses ESLint's `overrides`-equivalent in flat config: separate config objects with a `files` glob.

### Prettier

`.prettierrc` at the root:

```json
{
  "semi": true,
  "singleQuote": false,
  "trailingComma": "all",
  "printWidth": 100,
  "tabWidth": 2
}
```

No per-package Prettier config.

### Per-package placeholder code

Each package follows the same pattern:

| File | Purpose |
|---|---|
| `src/index.ts` | Exports one stub function |
| `src/index.test.ts` | One `expect` assertion |
| `src/index.property.test.ts` | One `fc.assert(fc.property(...))` |

`packages/engine` and `packages/adapters` export a typed identity function. `apps/web` and `apps/worker` export a `stub(): string` returning their name string.

### Import boundary enforcement detail

ESLint flat config objects with `files` globs target each boundary layer. The `no-restricted-imports` rule lists forbidden patterns as strings. Example for engine:

```ts
{
  files: ["packages/engine/src/**/*.ts"],
  rules: {
    "no-restricted-imports": ["error", {
      patterns: ["@flatline/adapters", "@flatline/web", "@flatline/worker",
                 "../../apps/*", "../../packages/adapters/*"]
    }]
  }
}
```

## Data Models

No runtime data models are introduced in this spec. The `Observation` shape and `Fact` type will be defined in a later spec inside `packages/engine`.

## Error Handling

The `validate` and `fixtures:fetch` stubs use `process.exit(1)` with an error message so they clearly fail rather than silently succeed.

## Testing Strategy

Each package has two test files:

- **Example test** (`src/index.test.ts`): one `it` block that calls the stub function and asserts the return value with `expect`. Proves Vitest is wired.
- **Property test** (`src/index.property.test.ts`): one `fc.assert(fc.property(fc.anything(), ...))` that checks the stub is a pure function (same input → same output). Proves fast-check runs and that `*.property.test.ts` files are picked up.

No mocking infrastructure is needed at this stage.

## Correctness Properties

### Property 1: Import boundary — engine isolation
For any TypeScript source file under `packages/engine/src/`, ESLint reports zero `no-restricted-imports` violations when the file contains no imports from `@flatline/adapters`, any `apps/*` package, or `scripts/`. Testable as a property: given a valid engine source file with no forbidden imports, `eslint` exits 0.

**Validates: Requirements 1.7**

### Property 2: Import boundary — adapters isolation
For any TypeScript source file under `packages/adapters/src/`, ESLint reports zero `no-restricted-imports` violations when the file contains no imports from any `apps/*` package. Testable as a property: same approach as Property 1 scoped to adapters.

**Validates: Requirements 1.7**

### Property 3: Stub function purity
For any value `x` of any type, calling `identity(x)` twice returns the same reference both times with no side effects. Testable as a property: `fc.assert(fc.property(fc.anything(), x => identity(x) === identity(x)))`.

**Validates: Requirements 2.2, 2.3**

### Property 4: Full pipeline pass
Running `npm install && npm run lint && npm run typecheck && npm test` on a clean clone exits 0. Testable as an example: the acceptance sequence described in requirement 8.1.

**Validates: Requirements 8.1**
