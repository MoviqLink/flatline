import { createContext, useContext, type ReactElement, type ReactNode } from "react";

export type FigureMode = "development" | "production";

const FigureModeContext = createContext<FigureMode>("production");

/** Supplies the mode that pages pass to Figure as its `mode` prop. Only main.tsx reads the build flag. */
export function FigureModeProvider(props: {
  readonly mode: FigureMode;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <FigureModeContext.Provider value={props.mode}>{props.children}</FigureModeContext.Provider>
  );
}

export function useFigureMode(): FigureMode {
  return useContext(FigureModeContext);
}
