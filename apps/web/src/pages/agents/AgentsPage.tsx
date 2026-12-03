import { useState, type ReactElement } from "react";
import { useFetch } from "../../data/FetchContext.js";
import { useLive } from "../../live/LiveContext.js";
import { PageHead } from "../../ui/PageHead.js";
import { Section } from "../../ui/Section.js";
import { Notice } from "../../ui/Notice.js";
import { Words } from "../../copy/word-rule.js";

export const STATE_PATH = "/api/v1/state.json";
export const LINE_PATTERN = "/api/v1/line/<ZONE>.txt";
export const MCP_PATH = "/mcp";
const MAX_LINES = 30;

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

/** At most 30 lines of one zone, as printed text. */
export function zoneExcerpt(state: unknown): string {
  const zones = (state as { zones?: Record<string, unknown> }).zones ?? {};
  const code = Object.keys(zones)[0];
  if (code === undefined) return "No zone in the file.";
  return JSON.stringify({ [code]: zones[code] }, null, 2)
    .split("\n")
    .slice(0, MAX_LINES)
    .join("\n");
}

function JsonBlock(): ReactElement {
  const fetchImpl = useFetch();
  const [text, setText] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const show = (): void => {
    setFailed(false);
    fetchImpl(STATE_PATH)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("no file"))))
      .then((j: unknown) => setText(zoneExcerpt(j)))
      .catch(() => setFailed(true));
  };
  return (
    <section className="card">
      <h3>The JSON file</h3>
      <p>
        Address: <code className="mono">{STATE_PATH}</code>. The reading, the zones, the grid, the
        devices and the sources, every figure with its source and certainty.
      </p>
      <button type="button" className="button" onClick={show}>
        Show one zone
      </button>
      {failed && <Notice>The file could not be read.</Notice>}
      {text !== null && (
        <pre className="mono desk-line" data-agents="excerpt">
          {text}
        </pre>
      )}
    </section>
  );
}

function LinesBlock(): ReactElement {
  const { state, view } = useLive();
  const first = state === null ? undefined : Object.entries(state.zones)[0];
  return (
    <section className="card">
      <h3>The one-line answers</h3>
      <p>
        Address: <code className="mono">{LINE_PATTERN}</code>, or{" "}
        <code className="mono">.short.txt</code> for the short line.
      </p>
      {first?.[1].line != null ? (
        <>
          <p className="small">
            Example, <code className="mono">/api/v1/line/{first[0]}.txt</code>
            {view.freshness === "stale" ? " (from a stale reading)" : ""}:
          </p>
          <pre className="mono desk-line">{first[1].line}</pre>
        </>
      ) : (
        <p className="small">No live reading yet, so there is no example line to show.</p>
      )}
    </section>
  );
}

function McpBlock(): ReactElement {
  return (
    <section className="card">
      <h3>MCP</h3>
      <p>
        Address: <code className="mono">{MCP_PATH}</code>, a POST with one JSON-RPC message.
      </p>
      <table className="table">
        <thead>
          <tr>
            <th scope="col">Tool</th>
            <th scope="col">What it returns</th>
          </tr>
        </thead>
        <tbody>
          {MCP_TOOLS.map(([name, what]) => (
            <tr key={name}>
              <td data-label="Tool" className="mono">
                <Words text={name} />
              </td>
              <td data-label="What it returns">{what}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="small">Client configuration to copy:</p>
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
    </div>
  );
}
