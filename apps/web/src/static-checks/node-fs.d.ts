// Minimal typed signatures for the Node calls used by the static scans (no Node types in browser code).
declare module "node:fs" {
  export function readdirSync(path: URL): string[];
  export function statSync(path: URL): { isDirectory(): boolean };
  export function existsSync(path: URL): boolean;
}
