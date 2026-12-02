# Flatline

An independent, open observatory that detects electrical blackouts from the outside, by fusing devices and signals that go quiet when the power fails.

Built with Kiro for Kiroween 2026 (category: Frankenstein).

Status: project set-up. Steering lives in `.kiro/steering/`, the checked data sources in `docs/SOURCES.md`, and the acceptance targets in `reference/`.

## Develop

Use Node 24. The version is pinned in `.nvmrc`.

```sh
npm install        # install workspace dependencies
npm test           # run the unit and property tests once
npm run lint       # check code with ESLint and formatting with Prettier
npm run typecheck  # type-check all packages with the TypeScript compiler
npm run build      # compile all packages
```

`npm run validate` and `npm run fixtures:fetch` are placeholders. They exit non-zero until they are built.

Licence: MIT.
