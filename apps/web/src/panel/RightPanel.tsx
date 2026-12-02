import type { ReactElement } from "react";
import { useBundle } from "../data/BundleContext.js";
import { FusedTraceChart } from "../charts/FusedTraceChart.js";
import { onsetOf } from "../charts/scale.js";
import { WitnessChart } from "../charts/WitnessChart.js";
import { shapeMissing } from "../rail/order.js";
import { useFigureMode } from "../shell/figure-mode.js";
import { Headline } from "./Headline.js";
import { HindsightSwitch } from "./HindsightSwitch.js";
import { AttributionSection } from "./AttributionSection.js";
import { CreditLines } from "./CreditLines.js";
import { EngineReadingSection } from "./EngineReadingSection.js";
import { VerifiedAccountSection } from "./VerifiedAccountSection.js";
import { WitnessStatusList } from "./WitnessStatusList.js";

/**
 * Opens when a Zone is selected. Order: headline, fused trace, one chart per Family on the shared
 * axis, then witness status, attribution, engine reading, verified account, then the credit lines.
 * `shapeCodes` is the set of Zone codes the country shapes file holds; when absent, no Zone is
 * reported as missing a shape.
 */
export function RightPanel(props: {
  readonly shapeCodes?: ReadonlySet<string>;
}): ReactElement | null {
  const { bundle, selectedZone, selectedBin, hindsightOn, setHindsight } = useBundle();
  const mode = useFigureMode();
  if (selectedZone === null) return null;
  const result = bundle.results[selectedZone]?.[String(selectedBin)];
  const noShape = props.shapeCodes !== undefined && shapeMissing(selectedZone, props.shapeCodes);
  const noWitnesses = result?.note === "No witnesses here";
  const onset = onsetOf(bundle.verifiedAccount);
  return (
    <aside className="right-panel" aria-label="Zone detail" data-panel="root">
      <Headline bundle={bundle} zone={selectedZone} result={result} noShape={noShape} mode={mode} />
      {!noWitnesses && (
        <>
          <HindsightSwitch on={hindsightOn} onChange={setHindsight} />
          <FusedTraceChart
            bundle={bundle}
            zone={selectedZone}
            currentBin={selectedBin}
            hindsightOn={hindsightOn}
            mode={mode}
          />
          {(bundle.series[selectedZone] ?? []).map((series) => (
            <WitnessChart
              key={series.family}
              series={series}
              bins={bundle.bins}
              currentBin={selectedBin}
              onset={onset}
              mode={mode}
            />
          ))}
        </>
      )}
      <WitnessStatusList result={result} mode={mode} />
      {result !== undefined && (
        <AttributionSection
          result={result}
          timeZone={bundle.zoneTimeZones[selectedZone] ?? bundle.timeZone}
          mode={mode}
        />
      )}
      <EngineReadingSection result={result} mode={mode} />
      <VerifiedAccountSection
        account={bundle.verifiedAccount}
        timeZone={bundle.zoneTimeZones[selectedZone] ?? bundle.timeZone}
      />
      <CreditLines lines={bundle.creditLines} />
    </aside>
  );
}
