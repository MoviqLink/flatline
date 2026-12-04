// Typed signatures of the Node calls the built-site check uses (no Node types in browser code).
declare module "node:fs" {
  export function readFileSync(path: URL, encoding: "utf8"): string;
}

declare module "node:vm" {
  export function runInNewContext(script: string, context: object): unknown;
}
