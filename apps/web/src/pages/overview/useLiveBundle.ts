import { useEffect, useRef, useState } from "react";
import type { ReplayBundle } from "@flatline/catalog-types";
import { useFetch } from "../../data/FetchContext.js";
import { loadLiveBundle } from "../../data/loaders.js";

export type LiveBundleState =
  | { readonly status: "idle" }
  | { readonly status: "loading" }
  | { readonly status: "ready"; readonly bundle: ReplayBundle }
  | { readonly status: "failed" };

/** The live bundle is large: one load per mount, the first time `enabled` is true. It is kept. */
export function useLiveBundle(enabled: boolean): LiveBundleState {
  const fetchImpl = useFetch();
  const [state, setState] = useState<LiveBundleState>({ status: "idle" });
  const started = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    if (!enabled || started.current) return;
    started.current = true;
    setState({ status: "loading" });
    loadLiveBundle(fetchImpl, Math.floor(Date.now() / 1000)).then(
      (r) => {
        if (!mounted.current) return;
        if (r.ok || r.status === "stale") setState({ status: "ready", bundle: r.value });
        else setState({ status: "failed" });
      },
      () => mounted.current && setState({ status: "failed" }),
    );
  }, [enabled, fetchImpl]);
  return state;
}
