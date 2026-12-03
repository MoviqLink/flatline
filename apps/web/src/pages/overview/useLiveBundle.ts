import { useEffect, useState } from "react";
import type { ReplayBundle } from "@flatline/catalog-types";
import { useFetch } from "../../data/FetchContext.js";
import { loadLiveBundle } from "../../data/loaders.js";

export type LiveBundleState =
  | { readonly status: "idle" }
  | { readonly status: "loading" }
  | { readonly status: "ready"; readonly bundle: ReplayBundle }
  | { readonly status: "failed" };

/** The live bundle is large: it is loaded the first time `enabled` turns true, and kept. */
export function useLiveBundle(enabled: boolean): LiveBundleState {
  const fetchImpl = useFetch();
  const [state, setState] = useState<LiveBundleState>({ status: "idle" });
  useEffect(() => {
    if (!enabled || state.status !== "idle") return;
    let live = true;
    setState({ status: "loading" });
    loadLiveBundle(fetchImpl, Math.floor(Date.now() / 1000)).then(
      (r) => {
        if (!live) return;
        if (r.ok || r.status === "stale") setState({ status: "ready", bundle: r.value });
        else setState({ status: "failed" });
      },
      () => live && setState({ status: "failed" }),
    );
    return () => {
      live = false;
    };
  }, [enabled, fetchImpl, state.status]);
  return state;
}
