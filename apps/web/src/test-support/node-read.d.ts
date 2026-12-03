// Typed signature of the one Node call the built-site check uses (no Node types in browser code).
declare module "node:fs" {
  export function readFileSync(path: URL, encoding: "utf8"): string;
}
