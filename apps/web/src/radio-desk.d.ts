// Types of the pure module of the gateway (apps/radio/src/query-reply.ts). The module is bundled from
// its source; this file keeps the web project's rootDir free of files outside apps/web.
declare module "@flatline/radio/desk" {
  import type { Lookup } from "@flatline/compact";
  export function inputTooLong(raw: string): boolean;
  export function replyLines(raw: string, query: string, lookup: Lookup): readonly string[];
  export const notUnderstoodLines: () => readonly string[];
}
