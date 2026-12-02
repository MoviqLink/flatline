/**
 * Delivery_Client: sends one Sentinel_Report to a URL as a JSON body.
 * The body holds the four report fields and nothing else. Tests use a fake client.
 */
import type { SentinelReport } from "@flatline/compact";

export type SendResult = { readonly status: number } | { readonly networkError: true };

export interface DeliveryClient {
  send(report: SentinelReport): Promise<SendResult>;
}

/** delivered: remove it. keep: leave it queued. drop: the receiver refused it, count it. */
export type Outcome = "delivered" | "keep" | "drop";

export function outcomeOf(result: SendResult): Outcome {
  if ("networkError" in result) return "keep";
  if (result.status >= 200 && result.status < 300) return "delivered";
  if (result.status >= 400 && result.status < 500) return "drop";
  return "keep";
}

/** The `fetch` implementation. Any thrown error, including a timeout, is a network error. */
export function fetchDelivery(
  url: string,
  timeoutSeconds: number,
  fetchFn: typeof fetch = fetch,
): DeliveryClient {
  return {
    async send(report) {
      const { charging, t, id, zone } = report;
      try {
        const response = await fetchFn(url, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ charging, t, id, zone }),
          signal: AbortSignal.timeout(timeoutSeconds * 1000),
        });
        await response.body?.cancel();
        return { status: response.status };
      } catch {
        return { networkError: true };
      }
    },
  };
}
