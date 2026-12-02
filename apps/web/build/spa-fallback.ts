// 404.html is index.html, so a deep link reaches the router on any static host.
import { copyFileSync } from "node:fs";
import { join } from "node:path";

export function writeFallback(siteDir: string): void {
  copyFileSync(join(siteDir, "index.html"), join(siteDir, "404.html"));
}
