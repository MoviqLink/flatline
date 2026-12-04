import { useEffect, useState } from "react";
import { useFetch } from "../../data/FetchContext.js";
import { readMonitorCountry, type MonitorReading } from "./monitor-reading.js";

type MonitorState =
  | { readonly status: "loading" | "unavailable"; readonly reading: null }
  | { readonly status: "ready"; readonly reading: MonitorReading };

export function useMonitorReading(zone: string): MonitorState {
  const fetchImpl = useFetch();
  const [state, setState] = useState<MonitorState>({ status: "loading", reading: null });

  useEffect(() => {
    let closed = false;
    let request: AbortController | null = null;
    let nextPoll = 0;
    let timeout = 0;

    async function refresh() {
      if (request) return;
      clearTimeout(nextPoll);
      const controller = new AbortController();
      request = controller;
      timeout = window.setTimeout(() => controller.abort(), 10_000);
      try {
        const response = await fetchImpl("/monitor/v1/countries/" + zone + ".json", {
          signal: controller.signal,
          cache: "no-store",
          credentials: "omit",
          redirect: "error",
        });
        if (!response.ok) throw new Error("Country monitor unavailable");
        const reading = readMonitorCountry(await response.json(), zone);
        if (!closed) setState({ status: "ready", reading });
      } catch {
        if (!closed) setState({ status: "unavailable", reading: null });
      } finally {
        clearTimeout(timeout);
        request = null;
        if (!closed) nextPoll = window.setTimeout(() => void refresh(), 30_000);
      }
    }

    const onVisible = () => {
      if (!document.hidden) void refresh();
    };
    void refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      closed = true;
      request?.abort();
      clearTimeout(timeout);
      clearTimeout(nextPoll);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [fetchImpl, zone]);

  return state;
}
