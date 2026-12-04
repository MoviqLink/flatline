import type { ReactElement } from "react";
import { useLanguage } from "../../i18n/LanguageContext.js";
import { useLive } from "../../live/LiveContext.js";
import { PageHead } from "../../ui/PageHead.js";
import { Section } from "../../ui/Section.js";
import { Words } from "../../copy/word-rule.js";

import { FieldAccess } from "./FieldAccess.js";
import { JsonBlock } from "./JsonBlock.js";

export { STATE_PATH, zoneExcerpt } from "./JsonBlock.js";
export const LINE_PATTERN = "/api/v1/line/<ZONE>.txt";
export const MCP_PATH = "/mcp";

export const MCP_TOOLS: readonly (readonly [string, string])[] = [
  ["list_zones", "Every watched zone with its level, probability and kind."],
  ["get_zone", "One zone of the JSON file, with its grid entry."],
  ["get_line", "The long or the short line of one zone."],
  ["list_blackouts", "The catalogue of replayable past events."],
  ["get_scoreboard", "The headline figures of the accuracy scoreboard."],
];

export const mcpConfig = (origin: string): string =>
  JSON.stringify(
    {
      mcpServers: {
        flatline: { command: "npx", args: ["-y", "mcp-remote", `${origin}${MCP_PATH}`] },
      },
    },
    null,
    2,
  );

function LinesBlock(): ReactElement {
  const { t } = useLanguage();
  const { state, view } = useLive();
  const first = state === null ? undefined : Object.entries(state.zones)[0];
  return (
    <section className="card">
      <h3>{t("The one-line answers")}</h3>
      <p>
        {t("Address:")} <code className="mono">{LINE_PATTERN}</code>
        {t(", or ")}
        <code className="mono">.short.txt</code>
        {t(" for the short line.")}
      </p>
      {first?.[1].line != null ? (
        <>
          <p className="small">
            {t("Example,")} <code className="mono">/api/v1/line/{first[0]}.txt</code>
            {view.freshness === "stale" ? t(" (from a stale reading)") : ""}:
          </p>
          <pre className="mono desk-line">{first[1].line}</pre>
        </>
      ) : (
        <p className="small">{t("No live reading yet, so there is no example line to show.")}</p>
      )}
    </section>
  );
}

function McpBlock(): ReactElement {
  const { t } = useLanguage();
  return (
    <section className="card">
      <h3>MCP</h3>
      <p>
        {t("Address:")} <code className="mono">{MCP_PATH}</code>
        {t(", a POST with one JSON-RPC message.")}
      </p>
      <table className="table">
        <thead>
          <tr>
            <th scope="col">{t("Tool")}</th>
            <th scope="col">{t("What it returns")}</th>
          </tr>
        </thead>
        <tbody>
          {MCP_TOOLS.map(([name, what]) => (
            <tr key={name}>
              <td data-label={t("Tool")} className="mono">
                <Words text={name} literal />
              </td>
              <td data-label={t("What it returns")}>{t(what)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="small">{t("Client configuration to copy:")}</p>
      <pre className="mono desk-line" data-agents="config">
        {mcpConfig(window.location.origin)}
      </pre>
    </section>
  );
}

export function AgentsPage(): ReactElement {
  return (
    <div className="page">
      <PageHead page="agents" />
      <Section title="Three ways to ask" level={2} lede="All addresses are on this site.">
        <div className="card-grid">
          <JsonBlock />
          <LinesBlock />
          <McpBlock />
        </div>
      </Section>
      <FieldAccess />
    </div>
  );
}
