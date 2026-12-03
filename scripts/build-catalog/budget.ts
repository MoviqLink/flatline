// The size budget the web build checks: gzip level 9, at most 600 KB of 1024 bytes per bundle.
// When a bundle is over, a longer bin is tried (every k-th Engine_Bin) and the stride is stated.
import { gzipSync } from "node:zlib";
import type { ReplayBundle } from "@flatline/catalog-types";
import type { Built } from "./types.ts";

export const MAX_BUNDLE_BYTES = 600 * 1024;
export const STRIDES: readonly number[] = [1, 2, 3, 4, 6];

export const gzipBytes = (text: string): number =>
  gzipSync(Buffer.from(text, "utf8"), { level: 9 }).length;

export const serialise = (b: unknown): string => `${JSON.stringify(b)}\n`;

export interface Fitted {
  readonly bundle: ReplayBundle;
  readonly text: string;
  readonly stride: number;
  readonly bytes: number;
}

/** Builds with the shortest stride whose file fits, or fails naming the size at the longest. */
export function fit(
  build: (stride: number) => Built<ReplayBundle>,
  limit = MAX_BUNDLE_BYTES,
): Built<Fitted> {
  let last = 0;
  for (const stride of STRIDES) {
    const r = build(stride);
    if (!r.ok) return r;
    const text = serialise(r.value);
    last = gzipBytes(text);
    if (last <= limit) return { ok: true, value: { bundle: r.value, text, stride, bytes: last } };
  }
  return { ok: false, error: `over budget at the longest bin: ${String(last)} bytes compressed` };
}
