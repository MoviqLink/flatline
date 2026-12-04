import { useEffect, useRef, useState } from "react";
import type { ReplayBundle } from "@flatline/catalog-types";
import { useFetch } from "../../data/FetchContext.js";
import { loadLiveBundle } from "../../data/loaders.js";

export type LiveBundleState =
  | { readonly status: "idle" }
  | { readonly status: "loading" }
  | { readonly status: "ready"; readonly bundle: ReplayBundle }
  | { readonly status: "failed" };

/** One request per publication on demand. A superseded response cannot replace newer evidence. */
export function useLiveBundle(enabled: boolean, publication = ""): LiveBundleState {
  const fetchImpl = useFetch();
  const [state, setState] = useState<LiveBundleState>({ status: "idle" });
  const pending = useRef<{
    key: string;
    fetcher: typeof fetchImpl;
    request: ReturnType<typeof loadLiveBundle>;
  } | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    if (pending.current?.key !== publication || pending.current.fetcher !== fetchImpl) {
      pending.current = {
        key: publication,
        fetcher: fetchImpl,
        request: loadLiveBundle(fetchImpl, Math.floor(Date.now() / 1000)),
      };
      setState({ status: "loading" });
    }
    pending.current.request.then(
      (result) => {
        if (active)
          setState(
            result.ok || result.status === "stale"
              ? { status: "ready", bundle: result.value }
              : { status: "failed" },
          );
      },
      () => {
        if (active) setState({ status: "failed" });
      },
    );
    return () => {
      active = false;
    };
  }, [enabled, publication, fetchImpl]);
  return state;
}
