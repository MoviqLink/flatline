/**
 * Runner: connects the report queue and the delivery client.
 *
 * Every report is queued first and then the queue is drained oldest first, so order holds even
 * when older reports wait behind a dead link. A report is sent exactly as it was queued, with its
 * original `id` and `t`, on every attempt. After a failed pass the next pass waits for
 * `retryBackoffSeconds` of the clock, so the reading loop is never blocked by a dead link.
 * The delivery client and the queue are the only outputs of a report: no radio, no line encoder.
 */
import { outcomeOf } from "./delivery.ts";
import type { DeliveryClient } from "./delivery.ts";
import type { QueuedReport } from "./program.ts";
import type { ReportQueue } from "./queue.ts";
import { NODE_SETTINGS } from "./settings.ts";

export interface RunnerDeps {
  readonly queue: ReportQueue;
  readonly client: DeliveryClient;
}

export class Runner {
  /** Reports the receiver refused with a status of 400 to 499. */
  rejected = 0;
  private retryAt = Number.NEGATIVE_INFINITY;

  private readonly deps: RunnerDeps;

  constructor(deps: RunnerDeps) {
    this.deps = deps;
  }

  async submit(reports: readonly QueuedReport[], now: number): Promise<void> {
    for (const entry of reports) this.deps.queue.push(entry);
    await this.drain(now, false);
  }

  /** One pass over the queue, oldest first. Returns true when the queue is empty. */
  async drain(now: number, force: boolean): Promise<boolean> {
    const { queue, client } = this.deps;
    if (!force && now < this.retryAt) return queue.size === 0;
    for (let head = queue.entries()[0]; head !== undefined; head = queue.entries()[0]) {
      const outcome = outcomeOf(await client.send(head.report));
      if (outcome === "keep") {
        this.retryAt = now + NODE_SETTINGS.retryBackoffSeconds.value;
        return false;
      }
      if (outcome === "drop") this.rejected += 1;
      queue.shift();
    }
    return true;
  }

  /** Input ended: one last pass, whatever the backoff. The rest stays in the queue file. */
  async finish(now: number): Promise<void> {
    await this.drain(now, true);
  }
}
