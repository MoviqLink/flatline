import { createContext, useContext, type ReactElement, type ReactNode } from "react";
import type { ScoreboardFile } from "@flatline/catalog-types";
import { LOADING, type LoadState } from "./CatalogContext.js";

const ScoreboardContext = createContext<LoadState<ScoreboardFile>>(LOADING);

export function ScoreboardProvider(props: {
  readonly state: LoadState<ScoreboardFile>;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <ScoreboardContext.Provider value={props.state}>{props.children}</ScoreboardContext.Provider>
  );
}

export const useScoreboard = (): LoadState<ScoreboardFile> => useContext(ScoreboardContext);
