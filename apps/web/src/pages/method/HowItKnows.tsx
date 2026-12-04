import type { ReactElement, ReactNode } from "react";
import { Section } from "../../ui/Section.js";
import { Words } from "../../copy/word-rule.js";
import { Blocks, GridNumbers, PowerOrNetwork, SilentDevices } from "./Drawings.js";

const BLOCKS: readonly { title: string; text: string; drawing: ReactNode }[] = [
  {
    title: "Devices that fall silent.",
    text: "One silent device means nothing. Hundreds in the same place, in the same minutes, do.",
    drawing: <SilentDevices />,
  },
  {
    title: "The grid's own numbers.",
    text: "Where a grid operator publishes its demand, a sudden fall against what is normal for that hour is a direct witness.",
    drawing: <GridNumbers />,
  },
  {
    title: "Independent blocks must agree.",
    text: "One block alone can raise a watch, never a confirmation.",
    drawing: <Blocks />,
  },
  {
    title: "Power or network.",
    text: "Flatline compares device reports, grid demand and routing. A drop in device reports while demand holds may indicate an internet disruption. Flatline leaves the cause open when the evidence is inconclusive.",
    drawing: <PowerOrNetwork />,
  },
];

export function HowItKnows(): ReactElement {
  return (
    <Section title="How it knows" level={2} lede="Four ideas, in the order the detector uses them.">
      <div className="card-grid">
        {BLOCKS.map((b) => (
          <article className="card" key={b.title}>
            {b.drawing}
            <h3>
              <Words text={b.title} />
            </h3>
            <p>
              <Words text={b.text} />
            </p>
          </article>
        ))}
      </div>
    </Section>
  );
}
