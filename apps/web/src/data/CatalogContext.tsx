import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import type { CatalogIndex, ScoreboardFile } from "@flatline/catalog-types";
import type { FetchLike, LoadFailure, LoadResult } from "./loaders.js";

/** State of one input that is loaded once per session. A failure is data, never a throw. */
export type LoadState<T> =
  | { readonly status: "loading" }
  | { readonly status: "ready"; readonly value: T }
  | { readonly status: LoadFailure; readonly reason: string };

export const LOADING = { status: "loading" } as const;

export const toState = <T,>(r: LoadResult<T>): LoadState<T> =>
  r.ok ? { status: "ready", value: r.value } : { status: r.status, reason: r.reason };

export const defaultFetch: FetchLike = (url, init) => fetch(url, init);

/** Runs `loader` once at mount. Unmounting before it settles drops the answer. */
export function useLoadOnce<T>(
  loader: (f: FetchLike) => Promise<LoadResult<T>>,
  fetchImpl: FetchLike,
): LoadState<T> {
  const [state, setState] = useState<LoadState<T>>(LOADING);
  useEffect(() => {
    let live = true;
    loader(fetchImpl).then(
      (r) => {
        if (live) setState(toState(r));
      },
      (e: unknown) => {
        if (live)
          setState({
            status: "unreachable",
            reason: e instanceof Error ? e.message : "load failed",
          });
      },
    );
    return () => {
      live = false;
    };
    // Once per session: the loader and fetch are fixed for the provider's life.
  }, []);
  return state;
}

const CatalogContext = createContext<LoadState<CatalogIndex>>(LOADING);

export function CatalogProvider(props: {
  readonly state: LoadState<CatalogIndex>;
  readonly children: ReactNode;
}): ReactElement {
  return <CatalogContext.Provider value={props.state}>{props.children}</CatalogContext.Provider>;
}

export const useCatalog = (): LoadState<CatalogIndex> => useContext(CatalogContext);

/** The index when it is ready, otherwise null. For the router's no-such-replay check. */
export const catalogOrNull = (s: LoadState<CatalogIndex>): CatalogIndex | null =>
  s.status === "ready" ? s.value : null;

export type { ScoreboardFile };
