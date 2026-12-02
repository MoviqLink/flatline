/**
 * Replay_Source: answers from a replay bundle at a given time.
 *
 * Reads `bundle.results` only, never `bundle.hindsight`: a hindsight figure never replaces what
 * was published in real time. For a zone it answers with the latest bin at or before `at()` that
 * holds a result for that zone. Before the zone's first result there is no answer.
 */
import type { Lookup } from "@flatline/compact";
import { validateReplayBundle } from "@flatline/catalog-types";
import type { ReplayBundle } from "@flatline/catalog-types";
import type { ZoneResult } from "@flatline/engine";
import type { SourceClient, SourceState } from "./source-client.ts";

export class ReplaySource implements SourceClient {
  private readonly bundle: ReplayBundle;
  private readonly at: () => number;

  /**
   * @param input the parsed bundle, not yet trusted
   * @param at UTC epoch seconds of the moment to answer for
   * @throws Error naming the failing field when the bundle is not valid
   */
  constructor(input: unknown, at: () => number) {
    this.at = at;
    const checked = validateReplayBundle(input);
    if (!checked.ok) throw new Error(`invalid replay bundle at ${checked.path}`);
    this.bundle = checked.value;
  }

  lookupFor(): Promise<Lookup> {
    const now = this.at();
    const { bundle } = this;
    const resultAt = (zone: string): ZoneResult | null => {
      if (!Object.hasOwn(bundle.results, zone)) return null;
      const perBin = bundle.results[zone] ?? {};
      let found: ZoneResult | null = null;
      for (const bin of bundle.bins) {
        if (bin > now) break;
        const result = Object.hasOwn(perBin, String(bin)) ? perBin[String(bin)] : undefined;
        if (result !== undefined) found = result;
      }
      return found;
    };
    return Promise.resolve({
      resultFor: (zone) => {
        const result = resultAt(zone);
        return result === null ? null : { result, origin: bundle.kind };
      },
      openZones: () => bundle.zones.filter((z) => resultAt(z)?.episode.open === true),
      creditLinesFor: (zone) => (bundle.zones.includes(zone) ? bundle.creditLines : []),
    });
  }

  /** A file on disk is always reachable. */
  unreachable(): SourceState {
    return { reachable: true };
  }
}
