import eslint from "@eslint/js";
import tseslint from "typescript-eslint";

// Boundary rules from .kiro/steering/structure.md:
//   - The engine never imports from adapters, apps or scripts.
//   - Adapters never import from apps.
// `no-restricted-imports` checks `import`, `export ... from` and `export * from`.
// `paths` match package names exactly; `patterns` use gitignore-style globs against the
// import specifier, so they also catch relative paths such as "../../adapters/src/x".

const ref = "See .kiro/steering/structure.md (Rules).";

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
          ],
        },
      ],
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
