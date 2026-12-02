import eslint from "@eslint/js";
import tseslint from "typescript-eslint";

// Boundary rules from .kiro/steering/structure.md:
//   - The engine never imports from adapters, apps or scripts.
//   - Adapters never import from apps.
// `no-restricted-imports` checks `import`, `export ... from` and `export * from`.
// `paths` match package names exactly; `patterns` use gitignore-style globs against the
// import specifier, so they also catch relative paths such as "../../adapters/src/x".

const ref = "See .kiro/steering/structure.md (Rules).";

// Purity rules for packages/engine (.kiro/steering/tech.md): the same code runs unchanged in
// Node, in a Cloudflare Worker and in a browser, so no clock, no randomness, no network, no
// `process` and no `node:` imports. Time and data are arguments.
const purity = "See .kiro/steering/tech.md (packages/engine).";

const adaptersPackage = [
  { name: "@flatline/adapters", message: `The engine must not import adapters. ${ref}` },
];
const webPackage = [{ name: "@flatline/web", message: `Packages must not import apps. ${ref}` }];
const workerPackage = [
  { name: "@flatline/worker", message: `Packages must not import apps. ${ref}` },
];

export default tseslint.config(
  {
    ignores: [
      "**/dist/**",
      "**/node_modules/**",
      "**/coverage/**",
      "reference/**",
      "fixtures/**",
      "catalog/**",
      "validation/**",
      ".kiro/**",
      ".cache/**",
    ],
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["packages/engine/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [...adaptersPackage, ...webPackage, ...workerPackage],
          patterns: [
            {
              group: ["@flatline/adapters/**", "**/adapters", "**/adapters/**"],
              message: `The engine must not import adapters. ${ref}`,
            },
            {
              group: ["@flatline/web/**", "@flatline/worker/**", "**/apps", "**/apps/**"],
              message: `The engine must not import apps. ${ref}`,
            },
            {
              group: ["**/scripts", "**/scripts/**"],
              message: `The engine must not import scripts. ${ref}`,
            },
            {
              group: ["node:*"],
              message: `The engine must not import Node built-ins. ${purity}`,
            },
          ],
        },
      ],
      "no-restricted-globals": [
        "error",
        { name: "fetch", message: `The engine must not touch the network. ${purity}` },
        { name: "process", message: `The engine must not use process. ${purity}` },
      ],
      "no-restricted-properties": [
        "error",
        { object: "Date", property: "now", message: `Time is an argument, not a clock. ${purity}` },
        {
          object: "Math",
          property: "random",
          message: `The engine must be deterministic. ${purity}`,
        },
        {
          object: "globalThis",
          property: "fetch",
          message: `The engine must not touch the network. ${purity}`,
        },
        {
          object: "globalThis",
          property: "process",
          message: `The engine must not use process. ${purity}`,
        },
      ],
      "no-restricted-syntax": [
        "error",
        {
          selector: "NewExpression[callee.name='Date'][arguments.length=0]",
          message: `new Date() without arguments reads the clock. Pass the time in. ${purity}`,
        },
      ],
    },
  },
  {
    // Engine tests may read fixtures and `reference/` from disk (a test is not engine source).
    // Same restrictions as above except the `node:*` pattern. `boundaries.test.ts` still scans
    // every non-test source file for Node imports.
    files: ["packages/engine/**/*.test.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [...adaptersPackage, ...webPackage, ...workerPackage],
          patterns: [
            {
              group: ["@flatline/adapters/**", "**/adapters", "**/adapters/**"],
              message: `The engine must not import adapters. ${ref}`,
            },
            {
              group: ["@flatline/web/**", "@flatline/worker/**", "**/apps", "**/apps/**"],
              message: `The engine must not import apps. ${ref}`,
            },
            {
              group: ["**/scripts", "**/scripts/**"],
              message: `The engine must not import scripts. ${ref}`,
            },
          ],
        },
      ],
    },
  },
  {
    // Hook scripts run in Node and are plain ES modules.
    files: ["scripts/**/*.mjs"],
    languageOptions: {
      globals: {
        process: "readonly",
        Buffer: "readonly",
        console: "readonly",
        performance: "readonly",
      },
    },
  },
  {
    files: ["packages/adapters/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [...webPackage, ...workerPackage],
          patterns: [
            {
              group: ["@flatline/web/**", "@flatline/worker/**", "**/apps", "**/apps/**"],
              message: `Adapters must not import apps. ${ref}`,
            },
          ],
        },
      ],
    },
  },
);
