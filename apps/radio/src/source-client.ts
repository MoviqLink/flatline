/**
 * The one file that states the gateway's source interface and the transport the API client uses.
 * The `Lookup` interface itself lives in `packages/compact`.
 */
import type { Lookup } from "@flatline/compact";

/** Whether the last `lookupFor` reached its source. */
export type SourceState =
  | { readonly reachable: true }
  | {
      readonly reachable: false;
      /** Seconds since the source last answered, or null when it never has. */
      readonly lastAnswerAgeSeconds: number | null;
    };

/**
 * Where the gateway gets answers. The gateway holds this interface and does not depend on which
 * implementation is behind it (Requirement 12.1).
 *
 * `lookupFor` is asynchronous because the API client reads the network. It never rejects: when the
 * source cannot be reached it returns a Lookup with no results, and `unreachable()` says so. An
 * empty Lookup must not be read as "all quiet": the caller checks `unreachable()` first.
 */
export interface SourceClient {
  /** A Lookup that reflects the source as of now. */
  lookupFor(): Promise<Lookup>;
  /** The state found by the most recent `lookupFor`. Before any call it is reachable. */
  unreachable(): SourceState;
}

/** What a transport hands back. `body` is the parsed JSON, or undefined when it did not parse. */
export interface TransportResponse {
  readonly status: number;
  readonly body: unknown;
}

/** GET a URL. May reject on a network error. The API client wraps every call. */
export type Transport = (url: string) => Promise<TransportResponse>;
