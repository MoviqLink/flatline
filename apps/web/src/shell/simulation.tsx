import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import { Words } from "../copy/word-rule.js";
import { SIMULATION_LABEL } from "../copy/copy.js";

interface SimulationValue {
  readonly simulation: boolean;
  readonly setSimulation: (on: boolean) => void;
}

const SimulationContext = createContext<SimulationValue>({
  simulation: false,
  setSimulation: () => undefined,
});

/**
 * Owns the Simulation_Label. The bundle loader (task 12) reports the loaded bundle's
 * kind through `useReportSimulation`. There is deliberately no way to hide the label
 * other than unloading the simulation bundle.
 */
export function SimulationProvider(props: { readonly children: ReactNode }): ReactElement {
  const [simulation, setSimulation] = useState(false);
  const value = useMemo(() => ({ simulation, setSimulation }), [simulation]);
  return <SimulationContext.Provider value={value}>{props.children}</SimulationContext.Provider>;
}

/** Call with `bundle.kind === "simulation"` while a bundle is loaded. Cleared on unmount. */
export function useReportSimulation(isSimulation: boolean): void {
  const { setSimulation } = useContext(SimulationContext);
  useEffect(() => {
    setSimulation(isSimulation);
    return () => setSimulation(false);
  }, [isSimulation, setSimulation]);
}

export function useSimulation(): boolean {
  return useContext(SimulationContext).simulation;
}

/** Rendered by the shell outside every element that cinema.css hides. */
export function SimulationBanner(): ReactElement | null {
  const simulation = useSimulation();
  if (!simulation) return null;
  return (
    <p className="simulation-label" role="status">
      <Words text={SIMULATION_LABEL} />
    </p>
  );
}
