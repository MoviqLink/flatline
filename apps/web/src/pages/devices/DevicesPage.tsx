import type { ReactElement } from "react";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { useLive } from "../../live/LiveContext.js";
import { Counter } from "../../ui/Counter.js";
import { LiveGate } from "../../ui/LiveState.js";
import { PageHead } from "../../ui/PageHead.js";
import { Section } from "../../ui/Section.js";
import { useLiveBundle } from "../overview/useLiveBundle.js";
import { LocalNodeGuide } from "./UpsGuideLink.js";
import { TerritoryMap } from "./TerritoryMap.js";
import { FamilyNotes } from "./FamilyNotes.js";
import { ZoneBars } from "./ZoneBars.js";

import { tallyProps, type Tally } from "./device-tally.js";

export { counted } from "./device-tally.js";

const MAX_COUNTERS = 5;

export function DevicesPage(): ReactElement {
  const { language, t } = useLanguage();
  const { state, view } = useLive();
  const evidence = useLiveBundle(true, state?.reading.generatedAt ?? "");
  const families = state === null ? [] : Object.entries(state.devices);
  const all = families.reduce<Tally>(
    (t, [, f]) => ({
      listed: t.listed + (f.worldwide?.expected.value ?? 0),
      reporting: t.reporting + (f.worldwide?.reported.value ?? 0),
    }),
    { listed: 0, reporting: 0 },
  );
  const shown = families.slice(0, MAX_COUNTERS);
  const rest = families.slice(MAX_COUNTERS);
  return (
    <div className="page">
      <PageHead page="devices" />
      <LiveGate what="Each family of devices will appear here with how many are reporting." />
      {state !== null && (
        <>
          <div className="counters">
            <Counter label="All devices" {...tallyProps(all, language)} certainty="measured" />
            {shown.map(([id, f]) => (
              <Counter
                key={id}
                label={f.label}
                {...(f.worldwide === null
                  ? { value: "n/a", unit: "not counted" }
                  : tallyProps(
                      {
                        listed: f.worldwide.expected.value,
                        reporting: f.worldwide.reported.value,
                      },
                      language,
                    ))}
                certainty={f.worldwide?.reported.certainty ?? "not in the live reading yet"}
              />
            ))}
          </div>
          {rest.length > 0 && (
            <details className="fold">
              <summary>{t("More families ({count})", { count: rest.length })}</summary>
              <ul className="rows">
                {rest.map(([id, f]) => (
                  <li key={id}>
                    {t(f.label)}:{" "}
                    {f.worldwide === null
                      ? t("not in the live reading yet")
                      : t("{reporting} of {expected} reporting", {
                          reporting: f.worldwide.reported.value,
                          expected: f.worldwide.expected.value,
                        })}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
      <FamilyNotes state={state} freshness={view.freshness} />
      <TerritoryMap evidence={evidence} />
      <LocalNodeGuide />
      {state !== null && (
        <>
          <Section title="By zone" level={2}>
            <ZoneBars state={state} />
          </Section>
        </>
      )}
    </div>
  );
}
