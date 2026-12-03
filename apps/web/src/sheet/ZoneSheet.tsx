import { useState, type ReactElement, type ReactNode } from "react";
import { FigureSourcesContext } from "../figure/Figure.js";
import { MagnitudeLine } from "../panel/MagnitudeLine.js";
import { FusedTraceChart } from "../charts/FusedTraceChart.js";
import { onsetOf } from "../charts/scale.js";
import { WitnessChart } from "../charts/WitnessChart.js";
import { useBundle } from "../data/BundleContext.js";
import { Glossary } from "../copy/Glossary.js";
import { AttributionSection } from "../panel/AttributionSection.js";
import { CreditLines } from "../panel/CreditLines.js";
import { EngineReadingSection } from "../panel/EngineReadingSection.js";
import { Headline } from "../panel/Headline.js";
import { HindsightSwitch } from "../panel/HindsightSwitch.js";
import { VerifiedAccountSection } from "../panel/VerifiedAccountSection.js";
import { WitnessStatusList } from "../panel/WitnessStatusList.js";
import { shapeMissing } from "../rail/order.js";
import { useFigureMode } from "../shell/figure-mode.js";
import { isWarmingUp } from "../timebar/replay-start.js";

const wide = (): boolean =>
  typeof window.matchMedia === "function" && window.matchMedia("(min-width: 900px)").matches;

function Fold(props: {
  readonly title: string;
  readonly open: boolean;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <details className="fold" open={props.open} data-fold={props.title}>
      <summary>{props.title}</summary>
      {props.children}
    </details>
  );
}

/**
 * The four sections of a zone: Answer, Evidence, Power or network, Sources. Answer is open, the rest
 * open on a tap; on a desktop Evidence is open too. It reads the bundle context, so the live reading
 * and a replay use the same sheet.
 */
export function ZoneSheet(props: {
  readonly shapeCodes?: ReadonlySet<string>;
  /** The one-line answer of the zone, when the live reading has it. */
  readonly line?: string | null;
}): ReactElement | null {
  const { bundle, selectedZone, selectedBin, hindsightOn, setHindsight } = useBundle();
  const mode = useFigureMode();
  const [evidenceOpen] = useState(wide);
  if (selectedZone === null) return null;
  const result = bundle.results[selectedZone]?.[String(selectedBin)];
  const noShape = props.shapeCodes !== undefined && shapeMissing(selectedZone, props.shapeCodes);
  const warming = isWarmingUp(bundle, selectedZone, selectedBin);
  const noWitnesses = result?.note === "No witnesses here";
  const tz = bundle.zoneTimeZones[selectedZone] ?? bundle.timeZone;
  const missingLead =
    bundle.kind === "live"
      ? "Not in the live reading yet"
      : "Missing witnesses (not in this replay)";
  return (
    <FigureSourcesContext.Provider value="on-demand">
      <aside className="right-panel sheet" aria-label="Zone detail" data-panel="root">
        <Fold title="Answer" open>
          <Headline
            bundle={bundle}
            zone={selectedZone}
            result={result}
            noShape={noShape}
            mode={mode}
            warmingUp={warming}
            compact
          />
          {props.line != null && (
            <p className="mono small" data-panel="line">
              {props.line}
            </p>
          )}
          <Glossary terms={["watch", "confirmed", "darkShare"]} />
        </Fold>
        <Fold title="Evidence" open={evidenceOpen}>
          {!noWitnesses && (
            <>
              {result !== undefined && <MagnitudeLine result={result} mode={mode} />}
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
                  onset={onsetOf(bundle.verifiedAccount)}
                  mode={mode}
                />
              ))}
            </>
          )}
          {noWitnesses && (
            <p>{warming ? "Warming up: not enough history yet" : "No witnesses here"}</p>
          )}
          {bundle.missingWitnesses.length > 0 && (
            <p data-panel="missing">
              {missingLead}: {bundle.missingWitnesses.join(", ")}
            </p>
          )}
        </Fold>
        <Fold title="Power or network" open={false}>
          {result !== undefined ? (
            <AttributionSection result={result} timeZone={tz} mode={mode} />
          ) : (
            <p>No attribution without a result.</p>
          )}
        </Fold>
        <Fold title="Sources" open={false}>
          <WitnessStatusList result={result} mode={mode} />
          <EngineReadingSection result={result} mode={mode} />
          <VerifiedAccountSection account={bundle.verifiedAccount} timeZone={tz} />
          <CreditLines lines={bundle.creditLines} />
        </Fold>
      </aside>
    </FigureSourcesContext.Provider>
  );
}
