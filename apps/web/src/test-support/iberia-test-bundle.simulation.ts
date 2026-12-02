// TEST DATA. Simulation variant of the Test_Bundle: same content, `kind` and `name` changed.
import type { ReplayBundle } from "@flatline/catalog-types";
import { iberiaTestBundle } from "./iberia-test-bundle.js";

export const iberiaTestBundleSimulation: ReplayBundle = {
  ...iberiaTestBundle,
  kind: "simulation",
  name: "Iberian Peninsula, simulated (test data)",
};
