// Minimal typed signature for the one Node call used by test helpers (no Node types in browser code).
declare module "node:fs" {
  export function readFileSync(path: URL, encoding: "utf8"): string;
}
