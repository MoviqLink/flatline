/**
 * Public surface of the compact package. It exports nothing that encodes or decodes a
 * sentinel report: the report has a type and no line format.
 */
export { answerQuery } from "./query.js";
export { decodeLine } from "./decode-line.js";
export { encodeLine } from "./encode-line.js";
export { printLine } from "./print-line.js";
export { encodeCachedAnswerLine, encodeUnreachableLine, encodeWaitLine } from "./unreachable.js";
export { LINE_SETTINGS } from "./settings.js";
export type { Setting, SettingKind } from "./settings.js";
export { QUERY_WORDS, TOKEN_LIST } from "./tokens.js";
export type { TokenEntry } from "./tokens.js";
export type {
  DecodeReason,
  DecodeResult,
  EncodeOptions,
  EncodeReason,
  EncodeResult,
  LineFields,
  Size,
} from "./fields.js";
export type { Lookup, Origin } from "./lookup.js";
export type { SentinelReport } from "./sentinel-report.js";
