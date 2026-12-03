// TEST DATA. Simulation variant of the Test_Bundle: `kind` and `name` changed, and every Fact
// carries "simulation:" source ids and the certainty "inferred", as the provenance check requires.
import type { ReplayBundle } from "@flatline/catalog-types";
import { asSimulation } from "./as-simulation.js";
import { iberiaTestBundle } from "./iberia-test-bundle.js";

export const iberiaTestBundleSimulation: ReplayBundle = {
  ...asSimulation(iberiaTestBundle),
  kind: "simulation",
  name: "Iberian Peninsula, simulated (test data)",
};
