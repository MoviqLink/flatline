// The JSON-RPC 2.0 envelope of the Model Context Protocol, hand-written: the SDK's HTTP
// transports are built for Node and for sessions, and this endpoint has neither.
export const PROTOCOL_VERSION = "2025-11-25";
export const SERVER_INFO = { name: "flatline-observatory", version: "1.0.0" } as const;

export type Id = string | number | null;

export interface RpcRequest {
  readonly jsonrpc: "2.0";
  readonly id?: Id;
  readonly method: string;
  readonly params?: unknown;
}

export type RpcResponse =
  | { readonly jsonrpc: "2.0"; readonly id: Id; readonly result: unknown }
  | {
      readonly jsonrpc: "2.0";
      readonly id: Id;
      readonly error: { readonly code: number; readonly message: string };
    };

export const PARSE_ERROR = -32700;
export const INVALID_REQUEST = -32600;
export const METHOD_NOT_FOUND = -32601;
export const INVALID_PARAMS = -32602;

export const ok = (id: Id, result: unknown): RpcResponse => ({ jsonrpc: "2.0", id, result });
export const fail = (id: Id, code: number, message: string): RpcResponse => ({
  jsonrpc: "2.0",
  id,
  error: { code, message },
});

export const isRecord = (x: unknown): x is Record<string, unknown> =>
  typeof x === "object" && x !== null && !Array.isArray(x);

export function isRequest(x: unknown): x is RpcRequest {
  if (!isRecord(x) || x["jsonrpc"] !== "2.0" || typeof x["method"] !== "string") return false;
  const id = x["id"];
  return id === undefined || id === null || typeof id === "string" || typeof id === "number";
}
