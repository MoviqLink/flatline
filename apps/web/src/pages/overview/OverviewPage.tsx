import { useMemo, useState, type ReactElement } from "react";
import { MapSlot } from "../../map/MapSlot.js";
import { liveVisual, rankOf, type LiveMapProps } from "../../map/live-zones.js";
import { useLive } from "../../live/LiveContext.js";
import { Link } from "../../router/Router.js";
import { Words } from "../../copy/word-rule.js";
import { Glossary } from "../../copy/Glossary.js";
import { Counter } from "../../ui/Counter.js";
import { Notice, Skeleton } from "../../ui/Notice.js";
import { Reveal } from "../../ui/Reveal.js";
import { Section } from "../../ui/Section.js";
import { Hero } from "./Hero.js";
import { LiveSheet } from "./LiveSheet.js";
import { Proven } from "./Proven.js";
import { SourcesNow } from "./SourcesNow.js";
import { useLiveBundle } from "./useLiveBundle.js";
import { ZoneList } from "./ZoneList.js";

function Panel(): ReactElement {
  const { view, state, loading } = useLive();
  const [selected, setSelected] = useState<string | null>(null);
  const bundle = useLiveBundle(selected !== null);
  const stale = view.freshness === "stale";
  const live = useMemo<LiveMapProps>(
    () => ({
      zones: view.zones.map((z) => ({
        code: z.code,
        name: z.name,
        state: liveVisual(z.level, z.darkShare, stale),
        rank: rankOf(z.level, stale),
      })),
      onSelect: setSelected,
    }),
    [view.zones, stale],
  );
  if (loading) return <Skeleton rows={5} />;
  if (state === null) {
    return (
      <Notice>
        {view.failed ? "The live reading could not be read." : "No live reading yet."} Zones will
        appear here with their level and dark share once the first reading is published. Meanwhile,
        real events are in{" "}
        <Link href="/history">
          <Words text="Blackout history" />
        </Link>
        .
      </Notice>
    );
  }
  return (
    <>
      {stale && <Notice>The live reading is stale. Levels are grey and are not current.</Notice>}
      <div className="overview-panel">
        <div className="overview-map">
          <MapSlot live={live} />
        </div>
        <ZoneList zones={view.zones} selected={selected} onSelect={setSelected} />
      </div>
      {selected !== null && (
        <LiveSheet zone={selected} line={state.zones[selected]?.line ?? null} bundle={bundle} />
      )}
    </>
  );
}

export function OverviewPage(): ReactElement {
  const { view, state, now } = useLive();
  const c = view.counters;
  return (
    <>
      <Hero />
      <div className="page overview-body">
        {c !== null && (
          <div className="counters" data-stale={view.freshness === "stale"}>
            <Counter
              label="Zones watched"
              value={String(c.watched)}
              unit="zones"
              certainty="inferred"
            />
            <Counter
              label="Confirmed"
              value={String(c.confirmed)}
              unit="zones"
              certainty="inferred"
            />
            <Counter label="On watch" value={String(c.onWatch)} unit="zones" certainty="inferred" />
            <Counter
              label="No reading"
              value={String(c.noReading)}
              unit="zones"
              certainty="measured"
            />
          </div>
        )}
        <Reveal>
          <section id="zones">
            <Section
              title="The zones"
              level={2}
              lede="Lit by the share of devices still reporting."
            >
              <Glossary terms={["watch", "confirmed", "darkShare"]} />
              <Panel />
            </Section>
          </section>
        </Reveal>
        {state !== null && (
          <Reveal>
            <SourcesNow state={state} now={now} />
          </Reveal>
        )}
        <Reveal>
          <Proven />
        </Reveal>
      </div>
    </>
  );
}
