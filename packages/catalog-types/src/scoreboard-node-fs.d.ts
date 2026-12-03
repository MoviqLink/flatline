// Minimal typed signature for the one Node call the scoreboard tests use (no Node types in this package).
declare module "node:fs" {
  export function readFileSync(path: URL, encoding: "utf8"): string;
}
