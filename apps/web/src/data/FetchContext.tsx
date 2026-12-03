import { createContext, useContext, type ReactElement, type ReactNode } from "react";
import { defaultFetch } from "./CatalogContext.js";
import type { FetchLike } from "./loaders.js";

const FetchContext = createContext<FetchLike>(defaultFetch);

/** The one fetch of the app, so that pages and tests use the same seam. Same-origin only. */
export function FetchProvider(props: {
  readonly fetchImpl: FetchLike;
  readonly children: ReactNode;
}): ReactElement {
  return <FetchContext.Provider value={props.fetchImpl}>{props.children}</FetchContext.Provider>;
}

export const useFetch = (): FetchLike => useContext(FetchContext);
